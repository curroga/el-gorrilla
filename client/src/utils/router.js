// React Router 7 aplaza cada navegación en una transición de React. Sin ella se pinta a la vez que el resto, como en la 6:
// «Buscar calle» enfoca el campo dentro de la pulsación (iOS) y al salir de una página privada no se acaba en Entrar.
export const OPCIONES_ROUTER = { useTransitions: false }
