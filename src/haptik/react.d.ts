import 'react'

declare module 'react' {
  interface InputHTMLAttributes<T> {
    /** Nativer Schalter in Safari ab 17.4. Andere Browser zeigen ein gewöhnliches Kästchen. */
    switch?: ''
  }
}
