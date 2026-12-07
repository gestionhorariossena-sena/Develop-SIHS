import { useState, type ReactNode } from 'react'
import { useAuth } from '../hooks/useAuth'
import { ChatContext, type TurnoChat } from './chat-context'

function ChatState({ children }: { children: ReactNode }) {
  const [turnos, setTurnos] = useState<TurnoChat[]>([])
  return <ChatContext.Provider value={{ turnos, setTurnos }}>{children}</ChatContext.Provider>
}

export function ChatProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  return <ChatState key={session?.user?.id ?? 'sin-sesion'}>{children}</ChatState>
}
