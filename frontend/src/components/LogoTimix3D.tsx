import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'

type LogoTimix3DProps = {
  className?: string
  animado?: boolean
}

const verde = 0x009b3a
const azul = 0x0b2545
const turquesa = 0x00c49f
const blanco = 0xffffff

function malla(
  geometria: THREE.BufferGeometry,
  color: number,
  metalness = 0.25,
  roughness = 0.24,
) {
  return new THREE.Mesh(geometria, new THREE.MeshStandardMaterial({ color, metalness, roughness }))
}

function engranaje(
  radio: number,
  interior: number,
  dientes: number,
  altura: number,
  profundidad: number,
  color: number,
) {
  const forma = new THREE.Shape()
  const paso = (Math.PI * 2) / dientes
  const ancho = paso * 0.42
  const punta = radio + altura

  forma.moveTo(radio, 0)
  for (let i = 0; i < dientes; i++) {
    const angulo = i * paso
    const inicioPunta = angulo + ancho * 0.2
    const finPunta = angulo + ancho * 0.8
    const finDiente = angulo + ancho

    forma.lineTo(Math.cos(inicioPunta) * punta, Math.sin(inicioPunta) * punta)
    forma.lineTo(Math.cos(finPunta) * punta, Math.sin(finPunta) * punta)
    forma.lineTo(Math.cos(finDiente) * radio, Math.sin(finDiente) * radio)
    forma.absarc(0, 0, radio, finDiente, (i + 1) * paso, false)
  }

  const abertura = new THREE.Path()
  abertura.absarc(0, 0, interior, 0, Math.PI * 2, true)
  forma.holes.push(abertura)

  const geometria = new THREE.ExtrudeGeometry(forma, {
    depth: profundidad,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.025,
    bevelThickness: 0.025,
  })

  return malla(geometria.center(), color, 0.28, 0.25)
}

function construirLogo() {
  const logo = new THREE.Group()
  logo.rotation.set(0.08, -0.22, 0)
  logo.position.y = 0.25

  const chasis = new THREE.Group()
  chasis.position.z = -0.22
  const barra = malla(new THREE.BoxGeometry(3.4, 0.24, 0.16), azul, 0.35, 0.3)
  barra.position.y = 0.72
  const columna = malla(new THREE.BoxGeometry(0.26, 2.35, 0.16), azul, 0.35, 0.3)
  columna.position.y = -0.35
  chasis.add(barra, columna)

  const ejes = [
    { x: 0, y: 0.72, radio: 0.32 },
    { x: -1.68, y: 0.72, radio: 0.22 },
    { x: 1.68, y: 0.72, radio: 0.22 },
    { x: 0, y: -1.45, radio: 0.26 },
  ]
  for (const { x, y, radio } of ejes) {
    const eje = malla(new THREE.CylinderGeometry(radio, radio, 0.3, 24), turquesa, 0.3, 0.25)
    eje.rotation.x = Math.PI / 2
    eje.position.set(x, y, 0.05)
    chasis.add(eje)
  }

  const central = engranaje(1.05, 0.76, 12, 0.18, 0.36, verde)
  central.position.set(0, 0.72, 0)

  const izquierdo = engranaje(0.56, 0.3, 9, 0.14, 0.32, verde)
  izquierdo.add(malla(new THREE.TorusGeometry(0.18, 0.05, 12, 24), blanco, 0.1, 0.2))
  izquierdo.position.set(-1.68, 0.72, 0)
  izquierdo.rotation.z = 0.2

  const derecho = engranaje(0.56, 0.3, 9, 0.14, 0.32, azul)
  const arcoDerecho = malla(new THREE.TorusGeometry(0.42, 0.11, 12, 24, Math.PI), verde, 0.2, 0.25)
  arcoDerecho.rotation.z = Math.PI / 2
  arcoDerecho.position.z = 0.15
  derecho.add(arcoDerecho, malla(new THREE.TorusGeometry(0.18, 0.05, 12, 24), turquesa, 0.1, 0.2))
  derecho.position.set(1.68, 0.72, 0)
  derecho.rotation.z = -0.2

  const inferior = engranaje(0.74, 0.42, 10, 0.16, 0.34, azul)
  const arcoInferior = malla(new THREE.TorusGeometry(0.56, 0.15, 14, 32, Math.PI), verde, 0.25, 0.25)
  arcoInferior.rotation.z = Math.PI / 2
  arcoInferior.position.z = 0.1
  const anilloInferior = malla(new THREE.TorusGeometry(0.24, 0.06, 12, 28, Math.PI * 1.45), verde, 0.15, 0.2)
  anilloInferior.rotation.z = Math.PI * 0.3
  inferior.add(arcoInferior, anilloInferior)
  inferior.position.set(0, -1.45, 0)

  const reloj = new THREE.Group()
  reloj.position.set(0, 0.72, 0.12)
  const esfera = malla(new THREE.CylinderGeometry(0.74, 0.74, 0.22, 40), blanco, 0.05, 0.18)
  esfera.rotation.x = Math.PI / 2
  const bisel = malla(new THREE.TorusGeometry(0.74, 0.045, 16, 48), azul, 0.3, 0.25)
  bisel.position.z = 0.09
  reloj.add(esfera, bisel)

  for (let i = 0; i < 12; i++) {
    const angulo = (i / 12) * Math.PI * 2
    const principal = i % 3 === 0
    const marca = malla(new THREE.BoxGeometry(principal ? 0.045 : 0.028, principal ? 0.11 : 0.07, 0.04), azul)
    marca.position.set(Math.cos(angulo) * 0.59, Math.sin(angulo) * 0.59, 0.11)
    marca.rotation.z = angulo - Math.PI / 2
    reloj.add(marca)
  }

  const pasador = malla(new THREE.CylinderGeometry(0.065, 0.065, 0.12, 20), azul)
  pasador.rotation.x = Math.PI / 2
  pasador.position.z = 0.14

  const hora = new THREE.Group()
  hora.position.z = 0.13
  hora.rotation.z = Math.PI / 4
  const manecillaHora = malla(new THREE.BoxGeometry(0.055, 0.32, 0.035), azul)
  manecillaHora.position.y = 0.14
  hora.add(manecillaHora)

  const minuto = new THREE.Group()
  minuto.position.z = 0.145
  minuto.rotation.z = -Math.PI / 4
  const manecillaMinuto = malla(new THREE.BoxGeometry(0.045, 0.46, 0.035), verde)
  manecillaMinuto.position.y = 0.21
  minuto.add(manecillaMinuto)

  reloj.add(pasador, hora, minuto)
  logo.add(chasis, central, izquierdo, derecho, inferior, reloj)
  return { logo, central, izquierdo, derecho, inferior, hora, minuto }
}

export function LogoTimix3D({ className, animado = true }: LogoTimix3DProps) {
  const contenedor = useRef<HTMLDivElement>(null)
  const [sinWebGL, setSinWebGL] = useState(false)

  useEffect(() => {
    const elemento = contenedor.current
    if (!elemento || sinWebGL) return

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    } catch {
      let desmontado = false
      queueMicrotask(() => {
        if (!desmontado) setSinWebGL(true)
      })
      return () => { desmontado = true }
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.15
    const canvas = renderer.domElement
    canvas.className = 'absolute inset-0 block size-full'
    canvas.setAttribute('aria-hidden', 'true')
    elemento.appendChild(canvas)

    const escena = new THREE.Scene()
    const camara = new THREE.PerspectiveCamera(45, 1, 0.1, 100)
    const { logo, central, izquierdo, derecho, inferior, hora, minuto } = construirLogo()
    const principal = new THREE.DirectionalLight(blanco, 2)
    principal.position.set(4, 6, 8)
    const rellenoTurquesa = new THREE.PointLight(turquesa, 0.85, 22, 0)
    rellenoTurquesa.position.set(-6, 4, -4)
    const rellenoVerde = new THREE.PointLight(verde, 0.65, 22, 0)
    rellenoVerde.position.set(6, -5, 4)
    escena.add(logo, new THREE.AmbientLight(blanco, 0.72), principal, rellenoTurquesa, rellenoVerde)

    const movimientoReducido = window.matchMedia('(prefers-reduced-motion: reduce)')
    let cuadro: number | undefined
    let ultimoInstante: number | undefined
    let tiempo = 0
    let visible = false

    const detener = () => {
      if (cuadro !== undefined) window.cancelAnimationFrame(cuadro)
      cuadro = undefined
      ultimoInstante = undefined
    }

    const iniciar = () => {
      if (animado && !movimientoReducido.matches && visible && cuadro === undefined) {
        cuadro = window.requestAnimationFrame(dibujar)
      }
    }

    function dibujar(instante: number) {
      cuadro = undefined
      tiempo += ultimoInstante === undefined ? 0 : Math.min((instante - ultimoInstante) / 1000, 0.05)
      ultimoInstante = instante

      logo.rotation.y = -0.22 + tiempo * 0.3
      logo.position.y = 0.25 + Math.sin(tiempo * 1.4) * 0.05
      const giro = tiempo * 0.45
      central.rotation.z = -giro
      izquierdo.rotation.z = giro * (12 / 9) + 0.2
      derecho.rotation.z = giro * (12 / 9) - 0.2
      inferior.rotation.z = giro * (12 / 10)
      hora.rotation.z = Math.PI / 4 - Math.sin(tiempo * 0.3) * 0.03
      minuto.rotation.z = -Math.PI / 4 - Math.sin(tiempo * 1.2) * 0.08

      renderer.render(escena, camara)
      iniciar()
    }

    const ajustar = () => {
      const { clientWidth: ancho, clientHeight: alto } = elemento
      visible = ancho > 0 && alto > 0
      if (!visible) {
        detener()
        return
      }

      camara.aspect = ancho / alto
      camara.position.z = Math.max(7, 7 / camara.aspect)
      camara.updateProjectionMatrix()
      renderer.setSize(ancho, alto, false)
      renderer.render(escena, camara)
      iniciar()
    }

    const actualizarMovimiento = () => {
      if (movimientoReducido.matches) detener()
      else iniciar()
    }

    const perderContexto = () => {
      detener()
      setSinWebGL(true)
    }

    const observer = new ResizeObserver(ajustar)
    observer.observe(elemento)
    movimientoReducido.addEventListener('change', actualizarMovimiento)
    canvas.addEventListener('webglcontextlost', perderContexto)
    ajustar()

    return () => {
      detener()
      observer.disconnect()
      movimientoReducido.removeEventListener('change', actualizarMovimiento)
      canvas.removeEventListener('webglcontextlost', perderContexto)
      logo.traverse((objeto) => {
        if (objeto instanceof THREE.Mesh) {
          objeto.geometry.dispose()
          objeto.material.dispose()
        }
      })
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    }
  }, [animado, sinWebGL])

  return (
    <div
      ref={contenedor}
      className={`relative grid aspect-square place-items-center ${className ?? ''}`}
      role="img"
      aria-label="TIMIX"
    >
      {sinWebGL && <span className="font-bold">TIMIX</span>}
    </div>
  )
}

export default LogoTimix3D
