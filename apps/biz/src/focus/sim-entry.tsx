import { createRoot } from 'react-dom/client'
import { Simulator } from './Simulator.tsx'
import './sim-entry.css'
createRoot(document.getElementById('root')!).render(<Simulator lab />)
