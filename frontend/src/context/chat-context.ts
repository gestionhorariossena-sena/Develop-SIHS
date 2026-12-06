import { createContext } from 'react'
import type { Dispatch, SetStateAction } from 'react'

export type FuenteChat = { tabla: string; id: string; contenido: string; referencia: number }
export type TurnoChat = { pregunta: string; respuesta: string; resultados: FuenteChat[]; tipo?: string }
export const ChatContext = createContext<{ turnos: TurnoChat[]; setTurnos: Dispatch<SetStateAction<TurnoChat[]>> } | null>(null)
