import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import senaLogo from '../assets/logo-sena.svg'
import { ThemeSelector } from './ThemeSelector'

interface AuthLayoutProps {
  children: ReactNode
}

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-surface">
      <header className="border-t-4 border-t-[#39a900] border-b border-b-outline-variant bg-surface-container-lowest">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-8">
          <Link to="/" className="flex items-center gap-3 rounded-md">
            <img src={senaLogo} alt="SENA" className="h-10 w-10 object-contain" />
            <div className="leading-tight">
              <p className="font-display text-lg font-semibold text-on-surface">TIMIX</p>
              <p className="text-xs text-on-surface-variant">SENA · CGMLTI</p>
            </div>
          </Link>
          <ThemeSelector />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-8 sm:py-12">
        <div className="w-full max-w-md rounded-xl border border-outline-variant bg-surface-container-lowest p-6 sm:p-8">
          {children}
        </div>
      </main>

      <footer className="border-t border-outline-variant bg-surface-container-lowest">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-on-surface-variant sm:px-8">
          <span>Servicio Nacional de Aprendizaje · Regional Distrito Capital</span>
          <span>v1.0</span>
        </div>
      </footer>
    </div>
  )
}
