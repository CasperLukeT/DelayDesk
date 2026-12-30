import type { ReactNode } from 'react'
import sunset from './sunset.svg'
import './intro.css'

type Props = { title: string, lead: ReactNode, children: ReactNode, className?: string }

export default function PageIntro({ title, lead, children, className = '' }: Props) {
  return <header className={'page-title ' + className}>
    <div className="horizon" aria-hidden="true">
      <img src={sunset} alt="" width="1440" height="396" />
    </div>
    <h1>{title}</h1>
    <p>{lead}</p>
    {children}
  </header>
}
