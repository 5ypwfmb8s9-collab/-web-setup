"""Kleiner Excel-Formel-Auswerter fuer Tests (Excel selbst gibt es hier nicht,
LibreOffice 24.2 kennt XLOOKUP/LET nicht).

Rechnet die Formeln einer Planungszeile (A..AA) so nach, wie Excel 365 es tut:
VLOOKUP/XLOOKUP/LET/FILTER/UNIQUE/SWITCH, strukturierte Verweise auf Tabellen
(Hilfsdaten_Artikel[Norm Kodu]), Typregeln (die Zahl 33 ist nicht der Text
"33"), leere Zellen (Ergebnis 0) usw. Statische Blaetter (Stammdaten,
Werke, ...) liefern ihre gespeicherten Werte, die Planungsblaetter werden
Zelle fuer Zelle ausgewertet. Gegen die echte Vorlage geprueft: rechnet
PRÜFEN / #WERT! / #DIV/0! genau so wie Excel.

    m = Mappe(pfad)
    m.setze("Almanca", "C5", 33); m.setze("Almanca", "G5", 999100201)
    zelle_wert(m, "Almanca", "F5")
"""
from __future__ import annotations

import math
import re
import zipfile

import numpy as np
import openpyxl
from lxml import etree
from openpyxl.formula.tokenizer import Token, Tokenizer
from openpyxl.utils import column_index_from_string, range_boundaries


class XlErr:
    def __init__(self, code):
        self.code = code

    def __repr__(self):
        return self.code

    def __eq__(self, other):
        return isinstance(other, XlErr) and other.code == self.code

    def __hash__(self):
        return hash(self.code)


NA, VALUE, DIV0, CALC, REF, NAME = (XlErr(c) for c in ("#N/A", "#WERT!", "#DIV/0!", "#CALC!", "#REF!", "#NAME?"))
ist_fehler = lambda v: isinstance(v, XlErr)


# ---------------------------------------------------------------- Skalare Regeln
def zahl(v):
    if ist_fehler(v):
        return v
    if v is None:
        return 0.0
    if isinstance(v, bool):
        return 1.0 if v else 0.0
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).strip()
    try:
        return float(s)
    except ValueError:
        return VALUE


def text(v):
    if ist_fehler(v):
        return v
    if v is None:
        return ""
    if isinstance(v, bool):
        return "TRUE" if v else "FALSE"
    if isinstance(v, (int, float)):
        f = float(v)
        if f == int(f) and abs(f) < 1e15:
            return str(int(f))
        return f"{f:.15g}"
    return str(v)


def _typ(v):
    if isinstance(v, bool):
        return 2
    if isinstance(v, (int, float)):
        return 0
    return 1


def vergleich(a, b, op):
    if ist_fehler(a):
        return a
    if ist_fehler(b):
        return b
    if a is None and b is None:
        a = b = 0.0
    elif a is None:
        a = "" if isinstance(b, str) else (False if isinstance(b, bool) else 0.0)
    elif b is None:
        b = "" if isinstance(a, str) else (False if isinstance(a, bool) else 0.0)
    ta, tb = _typ(a), _typ(b)
    if ta != tb:
        c = (ta > tb) - (ta < tb)
    elif ta == 1:
        x, y = a.lower(), b.lower()
        c = (x > y) - (x < y)
    else:
        x, y = float(a), float(b)
        c = (x > y) - (x < y)
    return {"=": c == 0, "<>": c != 0, "<": c < 0, ">": c > 0, "<=": c <= 0, ">=": c >= 0}[op]


def gleich_exakt(a, b):
    """Gleichheit wie bei VLOOKUP/XLOOKUP/SWITCH/UNIQUE (typgenau, Text ohne Gross/Klein)."""
    if ist_fehler(a) or ist_fehler(b):
        return False
    if a is None or b is None:
        return False
    return vergleich(a, b, "=") is True


def wahr(v):
    if ist_fehler(v):
        return v
    if v is None:
        return False
    if isinstance(v, bool):
        return v
    if isinstance(v, (int, float)):
        return v != 0
    s = str(v).upper()
    if s in ("TRUE", "FALSE"):
        return s == "TRUE"
    return VALUE


def arith(op):
    def f(a, b):
        x, y = zahl(a), zahl(b)
        if ist_fehler(x):
            return x
        if ist_fehler(y):
            return y
        if op == "+":
            return x + y
        if op == "-":
            return x - y
        if op == "*":
            return x * y
        if op == "/":
            return DIV0 if y == 0 else x / y
        if op == "^":
            try:
                return x ** y
            except (OverflowError, ZeroDivisionError):
                return XlErr("#NUM!")
        raise ValueError(op)
    return f


def verketten(a, b):
    x, y = text(a), text(b)
    if ist_fehler(x):
        return x
    if ist_fehler(y):
        return y
    return x + y


def _negativ(x):
    z = zahl(x)
    return z if ist_fehler(z) else -z


def _prozent(x):
    z = zahl(x)
    return z if ist_fehler(z) else z / 100


def _wenn(bedingung, dann, sonst):
    w = wahr(bedingung)
    if ist_fehler(w):
        return w
    return dann if w else sonst


def elementweise(f, *args):
    if not any(isinstance(a, np.ndarray) for a in args):
        return f(*args)
    return np.frompyfunc(f, len(args), 1)(*[a if isinstance(a, np.ndarray) else _skalar_arr(a) for a in args])


def _skalar_arr(v):
    a = np.empty((1, 1), dtype=object)
    a[0, 0] = v
    return a


def als_array(v):
    if isinstance(v, np.ndarray):
        return v if v.ndim == 2 else v.reshape(-1, 1)
    return _skalar_arr(v)


def skalar(v):
    if isinstance(v, np.ndarray):
        return v.flat[0] if v.size else CALC
    return v


def flach(*args):
    for a in args:
        if isinstance(a, np.ndarray):
            yield from a.flat
        else:
            yield a


# ---------------------------------------------------------------- Parser
class Knoten:
    def __init__(self, art, wert=None, kinder=()):
        self.art, self.wert, self.kinder = art, wert, list(kinder)


PRAEZ = {"=": 1, "<>": 1, "<": 1, ">": 1, "<=": 1, ">=": 1, "&": 2, "+": 3, "-": 3, "*": 4, "/": 4, "^": 5}


def parse(formel):
    if not formel.startswith("="):
        formel = "=" + formel
    tokens = [t for t in Tokenizer(formel).items if t.type != Token.WSPACE]
    pos = [0]

    def blick():
        return tokens[pos[0]] if pos[0] < len(tokens) else None

    def nimm():
        t = tokens[pos[0]]
        pos[0] += 1
        return t

    def primaer():
        t = nimm()
        if t.type == Token.OP_PRE:
            return Knoten("neg" if t.value == "-" else "pos", kinder=[ausdruck(6)])
        if t.type == Token.OPERAND:
            if t.subtype == Token.NUMBER:
                return Knoten("wert", float(t.value))
            if t.subtype == Token.TEXT:
                return Knoten("wert", t.value[1:-1].replace('""', '"'))
            if t.subtype == Token.LOGICAL:
                return Knoten("wert", t.value.upper() == "TRUE")
            if t.subtype == Token.ERROR:
                return Knoten("wert", XlErr(t.value))
            return Knoten("ref", t.value)
        if t.type == Token.FUNC and t.subtype == Token.OPEN:
            name = t.value[:-1].upper().replace("_XLFN.", "").replace("_XLWS.", "")
            args = []
            if blick().type == Token.FUNC and blick().subtype == Token.CLOSE:
                nimm()
                return Knoten("func", name, args)
            while True:
                if blick().type == Token.SEP:
                    args.append(Knoten("leer"))
                else:
                    args.append(ausdruck(0))
                s = nimm()
                if s.type == Token.FUNC and s.subtype == Token.CLOSE:
                    break
            return Knoten("func", name, args)
        if t.type == Token.PAREN and t.subtype == Token.OPEN:
            k = ausdruck(0)
            nimm()
            return k
        raise ValueError(f"unerwartet: {t.value!r} in {formel[:80]}")

    def ausdruck(minp):
        links = primaer()
        while True:
            t = blick()
            if t is None:
                break
            if t.type == Token.OP_POST:
                nimm()
                links = Knoten("prozent", kinder=[links])
                continue
            if t.type != Token.OP_IN or PRAEZ.get(t.value, -1) < minp:
                break
            nimm()
            rechts = ausdruck(PRAEZ[t.value] + 1)
            links = Knoten("op", t.value, [links, rechts])
        return links

    return ausdruck(0)


# ---------------------------------------------------------------- Arbeitsmappe
_REF = re.compile(r"^(?:(?:'((?:[^']|'')+)'|([^'!]+))!)?(\$?[A-Z]{1,3})?(\$?\d+)?(?::(\$?[A-Z]{1,3})?(\$?\d+)?)?$")
_STRUKT = re.compile(r"^([A-Za-z_][\w.]*)\[(?:\[#Data\],)?\[?([^\]]+)\]?\]$")


class Mappe:
    def __init__(self, pfad, planungsblaetter=("Almanca", "DHL UPS", "Rückstände")):
        self.wb_f = openpyxl.load_workbook(pfad, data_only=False)
        self.wb_v = openpyxl.load_workbook(pfad, data_only=True)
        self.planungsblaetter = set(planungsblaetter)
        self.eingaben = {}
        self.memo = {}
        self._arrays = {}
        self.tabellen = self._lies_tabellen(pfad)
        self._werte = {}

    def _lies_tabellen(self, pfad):
        z = zipfile.ZipFile(pfad)
        ns = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
              "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships"}
        wb = etree.fromstring(z.read("xl/workbook.xml"))
        rels = etree.fromstring(z.read("xl/_rels/workbook.xml.rels"))
        ziel = {r.get("Id"): r.get("Target") for r in rels}
        tabellen = {}
        for s in wb.find("m:sheets", ns):
            datei = "xl/" + ziel[s.get(f"{{{ns['r']}}}id")].lstrip("/").replace("xl/", "")
            relpfad = datei.replace("worksheets/", "worksheets/_rels/") + ".rels"
            if relpfad not in z.namelist():
                continue
            for r in etree.fromstring(z.read(relpfad)):
                if r.get("Type", "").endswith("/table"):
                    t = etree.fromstring(z.read("xl/tables/" + r.get("Target").split("/")[-1]))
                    spalten = [c.get("name") for c in t.find("m:tableColumns", ns)]
                    tabellen[t.get("displayName").upper()] = (s.get("name"), t.get("ref"), spalten)
        return tabellen

    def setze(self, blatt, zelle, wert):
        col, row = re.match(r"([A-Z]+)(\d+)", zelle).groups()
        self.eingaben[(blatt, int(row), column_index_from_string(col))] = wert
        self.memo.clear()

    def leere_eingaben(self):
        self.eingaben.clear()
        self.memo.clear()

    def _werte_blatt(self, blatt):
        if blatt not in self._werte:
            ws = self.wb_v[blatt]
            d = {}
            for row in ws.iter_rows():
                for c in row:
                    if c.value is not None:
                        d[(c.row, c.column)] = c.value
            self._werte[blatt] = (d, ws.max_row, ws.max_column)
        return self._werte[blatt]

    def zelle(self, blatt, row, col):
        key = (blatt, row, col)
        if key in self.eingaben:
            return self.eingaben[key]
        if blatt in self.planungsblaetter:
            if key in self.memo:
                return self.memo[key]
            f = self.wb_f[blatt].cell(row, col).value
            f = f.text if hasattr(f, "text") else f
            if isinstance(f, str) and f.startswith("="):
                self.memo[key] = None  # Kreisbezug-Schutz
                try:
                    v = skalar(self.auswerten(parse(f), blatt, row, {}))
                except RecursionError:
                    v = XlErr("#ZIRKEL!")
                v = 0.0 if v is None else v
                self.memo[key] = v
                return v
            return None if f in (None, "") else f
        return self._werte_blatt(blatt)[0].get((row, col))

    def bereich(self, blatt, c1, r1, c2, r2):
        key = (blatt, c1, r1, c2, r2)
        if key in self._arrays and blatt not in self.planungsblaetter:
            return self._arrays[key]
        maxr = self._werte_blatt(blatt)[1]
        r1 = r1 or 1
        r2 = min(r2 or maxr, maxr) if r2 else maxr
        arr = np.empty((max(0, r2 - r1 + 1), c2 - c1 + 1), dtype=object)
        for i in range(arr.shape[0]):
            for j in range(arr.shape[1]):
                arr[i, j] = self.zelle(blatt, r1 + i, c1 + j)
        if blatt not in self.planungsblaetter:
            self._arrays[key] = arr
        return arr

    def verweis(self, text_, blatt):
        m = _STRUKT.match(text_)
        if m and m.group(1).upper() in self.tabellen:
            tblatt, ref, spalten = self.tabellen[m.group(1).upper()]
            c1, r1, c2, r2 = range_boundaries(ref)
            idx = [s.upper() for s in spalten].index(m.group(2).upper())
            return self.bereich(tblatt, c1 + idx, r1 + 1, c1 + idx, r2)
        m = _REF.match(text_)
        if not m:
            return NAME
        qb, b, c1s, r1s, c2s, r2s = m.groups()
        ziel = (qb.replace("''", "'") if qb else b) or blatt
        c1 = column_index_from_string(c1s.replace("$", "")) if c1s else 1
        r1 = int(r1s.replace("$", "")) if r1s else None
        if c2s is None and r2s is None:
            if r1 is None:
                return NAME
            return self.zelle(ziel, r1, c1)
        c2 = column_index_from_string(c2s.replace("$", "")) if c2s else c1
        r2 = int(r2s.replace("$", "")) if r2s else None
        return self.bereich(ziel, c1, r1, c2, r2)

    # ------------------------------------------------------------ Auswertung
    def auswerten(self, k, blatt, row, umg):
        a = k.art
        if a == "wert":
            return k.wert
        if a == "leer":
            return None
        if a == "ref":
            name = k.wert.upper()
            if name in umg:
                return umg[name]
            return self.verweis(k.wert, blatt)
        if a == "neg":
            return elementweise(_negativ, self.auswerten(k.kinder[0], blatt, row, umg))
        if a == "pos":
            return self.auswerten(k.kinder[0], blatt, row, umg)
        if a == "prozent":
            return elementweise(_prozent, self.auswerten(k.kinder[0], blatt, row, umg))
        if a == "op":
            x = self.auswerten(k.kinder[0], blatt, row, umg)
            y = self.auswerten(k.kinder[1], blatt, row, umg)
            op = k.wert
            if op in ("=", "<>", "<", ">", "<=", ">="):
                return elementweise(lambda p, q: vergleich(p, q, op), x, y)
            if op == "&":
                return elementweise(verketten, x, y)
            return elementweise(arith(op), x, y)
        if a == "func":
            return self.funktion(k.wert, k.kinder, blatt, row, umg)
        raise ValueError(a)

    def funktion(self, name, args, blatt, row, umg):
        ev = lambda i: self.auswerten(args[i], blatt, row, umg)
        n = len(args)
        if name == "LET":
            neu = dict(umg)
            for i in range(0, n - 1, 2):
                neu[args[i].wert.upper()] = self.auswerten(args[i + 1], blatt, row, neu)
            return self.auswerten(args[-1], blatt, row, neu)
        if name == "IF":
            c = ev(0)
            if isinstance(c, np.ndarray):
                dann = ev(1)
                sonst = ev(2) if n > 2 else False
                return elementweise(_wenn, c, dann, sonst)
            w = wahr(c)
            if ist_fehler(w):
                return w
            if w:
                return ev(1) if n > 1 else True
            return ev(2) if n > 2 and args[2].art != "leer" else (False if n <= 2 else 0.0)
        if name == "IFERROR":
            v = ev(0)
            if isinstance(v, np.ndarray):
                alt = ev(1)
                return elementweise(lambda x, y: y if ist_fehler(x) else x, v, alt)
            return ev(1) if ist_fehler(v) else v
        if name in ("OR", "AND"):
            werte = []
            for i in range(n):
                v = ev(i)
                for x in flach(v):
                    if ist_fehler(x):
                        return x
                    if isinstance(x, str) and not isinstance(v, np.ndarray):
                        w = wahr(x)
                        if ist_fehler(w):
                            return w
                        werte.append(w)
                    elif isinstance(x, (bool, int, float)):
                        werte.append(bool(x))
            if not werte:
                return VALUE
            return any(werte) if name == "OR" else all(werte)
        if name == "NOT":
            w = wahr(skalar(ev(0)))
            return w if ist_fehler(w) else (not w)
        if name == "VLOOKUP":
            such = skalar(ev(0))
            tab = als_array(ev(1))
            spalte = int(zahl(skalar(ev(2))))
            if ist_fehler(such):
                return such
            for i in range(tab.shape[0]):
                if gleich_exakt(tab[i, 0], such):
                    return tab[i, spalte - 1]        # leer bleibt leer (0 erst als Zellergebnis)
            return NA
        if name == "XLOOKUP":
            such = skalar(ev(0))
            such_arr = als_array(ev(1))
            rueck = als_array(ev(2))
            if ist_fehler(such):
                return such
            for i, x in enumerate(such_arr.flat):
                if ist_fehler(x):
                    continue
                if gleich_exakt(x, such):
                    if rueck.shape[1] == 1 and such_arr.shape[1] == 1:
                        return rueck[i, 0]
                    return rueck[i:i + 1, :]
            if n > 3 and args[3].art != "leer":
                return ev(3)
            return NA
        if name == "XMATCH":
            such = skalar(ev(0))
            arr = als_array(ev(1))
            for i, x in enumerate(arr.flat):
                if gleich_exakt(x, such):
                    return float(i + 1)
            return NA
        if name == "SUM":
            s = 0.0
            for i in range(n):
                v = ev(i)
                if isinstance(v, np.ndarray):
                    for x in v.flat:
                        if ist_fehler(x):
                            return x
                        if isinstance(x, (int, float)) and not isinstance(x, bool):
                            s += x
                else:
                    z = zahl(v)
                    if ist_fehler(z):
                        return z
                    s += z
            return s
        if name == "UNIQUE":
            arr = als_array(ev(0))
            gesehen, zeilen = [], []
            for i in range(arr.shape[0]):
                zeile = tuple(arr[i, :])
                if not any(all(gleich_exakt(a, b) or (a is None and b is None) for a, b in zip(zeile, g)) for g in gesehen):
                    gesehen.append(zeile)
                    zeilen.append(i)
            return arr[zeilen, :]
        if name == "FILTER":
            arr = als_array(ev(0))
            inc = als_array(ev(1))
            zeilen = []
            for i in range(arr.shape[0]):
                x = inc[i if inc.shape[0] > 1 else 0, 0]
                if ist_fehler(x):
                    return x
                w = wahr(x)
                if ist_fehler(w):
                    return w
                if w:
                    zeilen.append(i)
            if not zeilen:
                return ev(2) if n > 2 else CALC
            return arr[zeilen, :]
        if name == "ROWS":
            v = ev(0)
            if ist_fehler(v):
                return v
            return float(als_array(v).shape[0])
        if name == "INDEX":
            arr = als_array(ev(0))
            r = int(zahl(skalar(ev(1)))) if n > 1 else 1
            c = int(zahl(skalar(ev(2)))) if n > 2 else 1
            if arr.shape[1] == 1 and n == 2:
                c = 1
            try:
                return arr[r - 1, c - 1]
            except IndexError:
                return REF
        if name == "SWITCH":
            x = skalar(ev(0))
            if ist_fehler(x):
                return x
            i = 1
            while i + 1 < n:
                if gleich_exakt(x, skalar(ev(i))):
                    return ev(i + 1)
                i += 2
            return ev(n - 1) if (n - 1) % 2 == 1 else NA
        if name == "VALUE":
            v = skalar(ev(0))
            if ist_fehler(v):
                return v
            if isinstance(v, bool):
                return VALUE
            if isinstance(v, (int, float)):
                return float(v)
            if v is None:
                return 0.0
            try:
                return float(str(v).strip())
            except ValueError:
                return VALUE
        if name in ("ROUNDUP", "ROUNDDOWN", "ROUND"):
            x = zahl(skalar(ev(0)))
            d = zahl(skalar(ev(1))) if n > 1 else 0.0
            if ist_fehler(x):
                return x
            if ist_fehler(d):
                return d
            f = 10 ** int(d)
            y = abs(x) * f
            y = round(y, 9)
            if name == "ROUNDUP":
                y = math.ceil(y)
            elif name == "ROUNDDOWN":
                y = math.floor(y)
            else:
                y = math.floor(y + 0.5)
            return math.copysign(y / f, x) if x else 0.0
        if name in ("MAX", "MIN"):
            werte = []
            for i in range(n):
                v = ev(i)
                for x in flach(v):
                    if ist_fehler(x):
                        return x
                    if isinstance(x, (int, float)) and not isinstance(x, bool):
                        werte.append(float(x))
                    elif not isinstance(v, np.ndarray):
                        z = zahl(x)
                        if ist_fehler(z):
                            return z
                        werte.append(z)
            if not werte:
                return 0.0
            return max(werte) if name == "MAX" else min(werte)
        if name == "MOD":
            a, b = zahl(skalar(ev(0))), zahl(skalar(ev(1)))
            if ist_fehler(a):
                return a
            if ist_fehler(b):
                return b
            if b == 0:
                return DIV0
            return a - b * math.floor(a / b)
        if name == "TRIM":
            return elementweise(lambda v: v if ist_fehler(text(v)) else " ".join(text(v).split()), ev(0))
        if name == "UPPER":
            return elementweise(lambda v: v if ist_fehler(text(v)) else text(v).upper(), ev(0))
        if name == "SUBSTITUTE":
            alt, neu = text(skalar(ev(1))), text(skalar(ev(2)))
            return elementweise(lambda v: v if ist_fehler(text(v)) else text(v).replace(alt, neu), ev(0))
        if name == "TEXT":
            v = skalar(ev(0))
            z = zahl(v)
            if ist_fehler(z):
                return text(v)
            return f"{z:,.0f}".replace(",", ".")
        if name == "ISNUMBER":
            v = skalar(ev(0))
            return isinstance(v, (int, float)) and not isinstance(v, bool)
        if name == "ISTEXT":
            v = skalar(ev(0))
            return isinstance(v, str)
        if name == "ISBLANK":
            return skalar(ev(0)) is None
        if name == "LEN":
            return elementweise(lambda v: v if ist_fehler(text(v)) else float(len(text(v))), ev(0))
        if name == "LEFT":
            k = int(zahl(skalar(ev(1)))) if n > 1 else 1
            return elementweise(lambda v: v if ist_fehler(text(v)) else text(v)[:k], ev(0))
        if name == "NA":
            return NA
        if name == "TEXTJOIN":
            trenner = text(skalar(ev(0)))
            leere_weg = wahr(skalar(ev(1)))
            teile = []
            for i in range(2, n):
                for x in flach(ev(i)):
                    if ist_fehler(x):
                        return x
                    t = text(x)
                    if t or not leere_weg:
                        teile.append(t)
            return trenner.join(teile)
        raise NotImplementedError(name)


ANZEIGE_SPALTEN = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "N", "O", "P", "Q", "R", "S", "T", "U", "V", "X", "Y", "AA"]


def zeile_auswerten(mappe, blatt, row, spalten=ANZEIGE_SPALTEN):
    return {s: mappe.zelle(blatt, row, column_index_from_string(s)) for s in spalten}


def zelle_wert(mappe, blatt, ref):
    col, row = re.match(r"([A-Z]+)(\d+)", ref).groups()
    return mappe.zelle(blatt, int(row), column_index_from_string(col))
