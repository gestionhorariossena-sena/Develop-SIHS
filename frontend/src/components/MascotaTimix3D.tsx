import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

function construirMascota() {
  const geometrías = new Set<THREE.BufferGeometry>()
  const materiales = new Set<THREE.Material>()

  function metal(color: number, metalness = 0.32) {
    const material = new THREE.MeshStandardMaterial({ color, metalness, roughness: 0.28 })
    materiales.add(material)
    return material
  }

  function malla(
    grupo: THREE.Group,
    geometría: THREE.BufferGeometry,
    material: THREE.Material,
    posición: [number, number, number],
    giro = 0,
  ) {
    geometrías.add(geometría)
    const objeto = new THREE.Mesh(geometría, material)
    objeto.position.set(...posición)
    objeto.rotation.z = giro
    grupo.add(objeto)
  }

  function bloque(
    grupo: THREE.Group,
    dimensiones: [number, number, number],
    radio: number,
    material: THREE.Material,
    posición: [number, number, number],
    giro = 0,
  ) {
    malla(grupo, new RoundedBoxGeometry(...dimensiones, 2, radio), material, posición, giro)
  }

  const verde = metal(0x1e5b2a)
  const lima = metal(0x8ce14b)
  const melocotón = metal(0xf5b47d)
  const crema = metal(0xfce6d2)
  const salvia = metal(0xb7c79e, 0.42)
  const pantalla = metal(0x14171a, 0.15)
  const gesto = new THREE.MeshBasicMaterial({ color: 0xe6ffcc })
  materiales.add(gesto)

  const robot = new THREE.Group()
  const cabeza = new THREE.Group()
  cabeza.position.y = 1.85
  robot.add(cabeza)
  bloque(cabeza, [2.05, 1.52, 1.22], 0.24, verde, [0, 0, 0])
  bloque(cabeza, [1.7, 1.16, 0.18], 0.08, lima, [0, 0, 0.61])
  bloque(cabeza, [1.48, 0.94, 0.1], 0.045, pantalla, [0, 0, 0.71])
  for (const x of [-0.46, 0.46]) {
    malla(cabeza, new THREE.CylinderGeometry(0.24, 0.26, 0.22, 24), verde, [x, 0.83, 0])
    malla(cabeza, new THREE.TorusGeometry(0.14, 0.034, 8, 20, Math.PI), gesto, [x, 0.06, 0.77])
  }
  malla(cabeza, new THREE.TorusGeometry(0.14, 0.038, 8, 20, Math.PI), gesto, [0, -0.14, 0.77], Math.PI)

  bloque(robot, [1.78, 1.72, 1.15], 0.18, melocotón, [0, 0.12, 0])
  bloque(robot, [1.42, 1.3, 0.12], 0.05, pantalla, [0, 0.1, 0.57])
  const libre = metal(0x303d41)
  const sena = metal(0x009b3a)
  const turquesa = metal(0x00c49f)
  const menta = metal(0xaee8a8)
  const naranja = metal(0xff7928)
  const horarios = [
    [sena, libre, turquesa, menta, libre],
    [libre, naranja, melocotón, libre, turquesa],
    [turquesa, menta, libre, naranja, sena],
  ]
  const celda = new RoundedBoxGeometry(0.23, 0.34, 0.045, 2, 0.017)
  horarios.forEach((fila, y) => fila.forEach((material, x) => {
    malla(robot, celda, material, [(x - 2) * 0.265, (1 - y) * 0.395 + 0.1, 0.64])
  }))

  bloque(robot, [1.66, 0.56, 1.04], 0.14, crema, [0, -1.1, 0])
  for (const x of [-0.46, 0.46]) {
    malla(robot, new THREE.CylinderGeometry(0.24, 0.24, 0.22, 20), crema, [x, 1.02, 0])
    bloque(robot, [0.64, 0.54, 0.86], 0.1, crema, [x, -1.53, 0])
    bloque(robot, [0.68, 0.32, 1.02], 0.1, verde, [x, -1.87, 0.08])
    bloque(robot, [0.7, 0.18, 1.04], 0.07, lima, [x, -2.07, 0.08])
  }

  const pinza = new THREE.TorusGeometry(0.19, 0.065, 10, 28, Math.PI * 1.55)
  bloque(robot, [0.46, 0.72, 0.46], 0.1, verde, [-1.18, 0.51, 0])
  bloque(robot, [0.42, 0.54, 0.42], 0.08, crema, [-1.26, -0.06, 0.05], -0.22)
  malla(robot, pinza, salvia, [-1.36, -0.48, 0.08], -0.12)

  const brazo = new THREE.Group()
  brazo.position.set(1.06, 0.45, 0)
  bloque(brazo, [0.46, 0.52, 0.46], 0.1, verde, [0.06, -0.05, 0])
  bloque(brazo, [0.44, 0.74, 0.44], 0.1, verde, [0.26, 0.34, 0.04], -0.45)
  bloque(brazo, [0.42, 0.5, 0.42], 0.08, crema, [0.5, 0.84, 0.06], -0.35)
  malla(brazo, pinza, salvia, [0.66, 1.28, 0.08], Math.PI - 0.25)
  robot.add(brazo)
  robot.rotation.y = -0.2

  return {
    robot,
    brazo,
    liberar() {
      geometrías.forEach(geometría => geometría.dispose())
      materiales.forEach(material => material.dispose())
    },
  }
}

export default function MascotaTimix3D() {
  const espacio = useRef<HTMLDivElement>(null)
  const saludar = useRef<(() => void) | null>(null)
  const [visible, setVisible] = useState(false)
  const [puedeSaludar, setPuedeSaludar] = useState(false)

  useEffect(() => {
    const contenedor = espacio.current
    if (!contenedor || typeof WebGL2RenderingContext === 'undefined') return

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    } catch {
      return
    }

    const canvas = renderer.domElement
    canvas.className = 'absolute inset-0 block size-full'
    canvas.setAttribute('aria-hidden', 'true')
    contenedor.appendChild(canvas)
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))

    const escena = new THREE.Scene()
    const cámara = new THREE.OrthographicCamera(-2.8, 2.8, 2.8, -2.8, 0.1, 30)
    cámara.position.set(0.15, 0.95, 9)
    cámara.lookAt(0.15, 0.32, 0)
    const principal = new THREE.DirectionalLight(0xffffff, 2.2)
    principal.position.set(-3, 6, 6)
    const lateral = new THREE.DirectionalLight(0xd3f5e5, 1.3)
    lateral.position.set(3, 2, -4)
    const { robot, brazo, liberar } = construirMascota()
    escena.add(robot, new THREE.HemisphereLight(0xffffff, 0xafc2aa, 2.1), principal, lateral)

    const movimientoReducido = window.matchMedia('(prefers-reduced-motion: reduce)')
    let cuadro: number | undefined
    let inicio: number | undefined
    let contextoPerdido = false

    function dibujar() {
      if (!contextoPerdido) renderer.render(escena, cámara)
    }

    function detenerSaludo() {
      if (cuadro !== undefined) window.cancelAnimationFrame(cuadro)
      cuadro = undefined
      inicio = undefined
      brazo.rotation.z = 0
    }

    function animar(instante: number) {
      inicio ??= instante
      const progreso = Math.min((instante - inicio) / 930, 1)
      brazo.rotation.z = 0.22 * Math.sin(progreso * 4 * Math.PI) * Math.sin(progreso * Math.PI)
      dibujar()
      if (progreso < 1) cuadro = window.requestAnimationFrame(animar)
      else detenerSaludo()
    }

    const ajustar = () => {
      if (contextoPerdido) return
      const { clientWidth: ancho, clientHeight: alto } = contenedor
      if (!ancho || !alto) return
      const aspecto = ancho / alto
      const mitadVertical = 2.8 / Math.min(aspecto, 1)
      cámara.left = -mitadVertical * aspecto
      cámara.right = mitadVertical * aspecto
      cámara.top = mitadVertical
      cámara.bottom = -mitadVertical
      cámara.updateProjectionMatrix()
      renderer.setSize(ancho, alto, false)
      dibujar()
      setVisible(true)
      setPuedeSaludar(!movimientoReducido.matches)
    }

    function alCambiarPreferencia() {
      if (movimientoReducido.matches) {
        detenerSaludo()
        dibujar()
      }
      setPuedeSaludar(!contextoPerdido && !movimientoReducido.matches)
    }

    function alPerderContexto() {
      contextoPerdido = true
      detenerSaludo()
      canvas.remove()
      setVisible(false)
      setPuedeSaludar(false)
    }

    saludar.current = () => {
      if (cuadro === undefined && !contextoPerdido && !movimientoReducido.matches) {
        cuadro = window.requestAnimationFrame(animar)
      }
    }
    const observador = new ResizeObserver(ajustar)
    observador.observe(contenedor)
    movimientoReducido.addEventListener('change', alCambiarPreferencia)
    canvas.addEventListener('webglcontextlost', alPerderContexto)
    ajustar()

    return () => {
      saludar.current = null
      detenerSaludo()
      observador.disconnect()
      canvas.removeEventListener('webglcontextlost', alPerderContexto)
      movimientoReducido.removeEventListener('change', alCambiarPreferencia)
      liberar()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    }
  }, [])

  return (
    <div className="relative size-full">
      <div ref={espacio} className="absolute inset-0 grid place-items-center" role="img" aria-label="Mascota TIMIX">
        {!visible && <span className="material-symbols-outlined text-[44px] text-primary" aria-hidden="true">smart_toy</span>}
      </div>
      {visible && puedeSaludar && (
        <button
          type="button"
          aria-label="Saludar a TIMIX"
          onClick={() => saludar.current?.()}
          className="absolute bottom-0 right-0 grid size-8 place-items-center rounded-lg text-primary hover:bg-surface-container-high focus-visible:outline-2 focus-visible:outline-primary"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">waving_hand</span>
        </button>
      )}
    </div>
  )
}
