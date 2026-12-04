import Phaser from 'phaser'
import { coast, factions, height, map, width } from './scenario.js'
import {
  canAdvance, income, lastTurn, maxStrength, newCampaign, reinforce,
  reinforceCost, resolveTurn, supplied, unitAt,
} from './rules.js'

const byId = id => document.getElementById(id)
const html = Object.fromEntries(
  ['turn', 'industry', 'end', 'supply', 'factions', 'selection', 'detail', 'order',
    'hold', 'reinforce', 'log', 'restart'].map(id => [id, byId(id)]),
)
const colorCss = value => '#' + value.toString(16).padStart(6, '0')
const points = polygon => polygon.map(([x, y]) => ({ x, y }))
const coastline = points(coast)

for (const [side, faction] of factions.entries()) {
  const card = document.createElement('div')
  card.className = 'faction'
  card.style.setProperty('--faction', colorCss(faction.color))
  const portrait = document.createElement('div')
  portrait.className = 'portrait'
  portrait.style.backgroundPosition = `${side * 50}% 36%`
  const text = document.createElement('div')
  const name = document.createElement('strong')
  name.textContent = faction.commander
  const team = document.createElement('small')
  team.textContent = faction.name + (side === 0 ? ' · вы' : '')
  text.append(name, team)
  card.append(portrait, text)
  html.factions.append(card)
}

class Theater extends Phaser.Scene {
  create() {
    this.state = newCampaign()
    this.selected = null
    this.focus = null
    this.supplyVisible = false
    this.graphics = this.add.graphics()
    this.labels = this.add.container()
    this.coastMask = this.make.graphics({ add: false })
    this.coastMask.fillStyle(0xffffff).fillPoints(coastline, true)
    this.graphics.setMask(this.coastMask.createGeometryMask())
    this.input.on('pointerdown', pointer => this.selectAt(pointer.x, pointer.y))
    html.end.onclick = () => {
      resolveTurn(this.state)
      this.refresh()
    }
    html.supply.onclick = () => {
      this.supplyVisible = !this.supplyVisible
      this.refresh()
    }
    html.hold.onclick = () => {
      this.activeUnit.order = { kind: 'hold' }
      this.refresh()
    }
    html.reinforce.onclick = () => {
      reinforce(this.state, this.activeUnit)
      this.refresh()
    }
    html.restart.onclick = () => {
      this.state = newCampaign()
      this.selected = null
      this.focus = null
      this.refresh()
    }
    this.refresh()
  }

  get activeUnit() {
    return this.state.units.find(unit => unit.id === this.selected)
  }

  selectAt(x, y) {
    if (!Phaser.Geom.Polygon.Contains(new Phaser.Geom.Polygon(coastline), x, y)) return
    const province = map.find(({ polygon }) =>
      Phaser.Geom.Polygon.Contains(new Phaser.Geom.Polygon(points(polygon)), x, y))
    if (!province) return
    this.focus = province.id
    const occupant = unitAt(this.state, province.id)
    if (occupant?.side === 0) this.selected = occupant.id
    else if (this.activeUnit && !this.state.result && canAdvance(this.state, this.activeUnit, province.id)) {
      this.activeUnit.order = { kind: 'advance', target: province.id }
    }
    this.refresh()
  }

  label(x, y, text, options = {}) {
    this.labels.add(this.add.text(x, y, text, {
      fontFamily: 'system-ui, sans-serif', fontSize: '12px', color: '#fff7e3',
      stroke: '#202b31', strokeThickness: 3, ...options,
    }).setOrigin(0.5))
  }

  drawOrder(from, to) {
    const g = this.graphics
    const angle = Phaser.Math.Angle.Between(from.x, from.y, to.x, to.y)
    const dx = Math.cos(angle)
    const dy = Math.sin(angle)
    const length = Phaser.Math.Distance.Between(from.x, from.y, to.x, to.y)
    g.lineStyle(3, 0xffe4a5)
    for (let step = 26; step < length - 26; step += 13) {
      const end = Math.min(step + 7, length - 26)
      g.lineBetween(from.x + step * dx, from.y + step * dy, from.x + end * dx, from.y + end * dy)
    }
    const x = to.x - 25 * dx
    const y = to.y - 25 * dy
    g.fillStyle(0xffe4a5).fillTriangle(x, y, x - 10 * dx - 6 * dy, y - 10 * dy + 6 * dx,
      x - 10 * dx + 6 * dy, y - 10 * dy - 6 * dx)
  }

  drawMap() {
    const g = this.graphics
    const { owners, units } = this.state
    const networks = factions.map((_, side) => supplied(this.state, side))
    g.clear()
    this.labels.removeAll(true)
    for (const province of map) {
      const { id, x, y, polygon, terrain } = province
      const side = owners[id]
      const active = this.activeUnit
      const available = active && !this.state.result && canAdvance(this.state, active, id)
      const linked = networks[side].has(id)
      const tint = Phaser.Display.Color.IntegerToColor(factions[side].color)
      tint.darken(terrain === 'горы' ? 32 : terrain === 'лес' ? 22 : 10)
      if (available || this.focus === id) tint.lighten(12)
      g.fillStyle(tint.color, this.supplyVisible && !linked ? 0.32 : 1).fillPoints(points(polygon), true)
      g.lineStyle(this.focus === id ? 3 : 1.25, this.focus === id ? 0xffdf99 : 0x18272a, 0.85)
      g.strokePoints(points(polygon), true)
      this.label(x, y + 29, province.name, { fontSize: '11px' })
      if (terrain === 'горы' || terrain === 'лес') {
        this.label(x, y - 29, terrain === 'горы' ? '▲ ▲' : '♠ ♠', { color: '#d6d6be' })
      }
      if (factions.some(({ hq }) => hq === id)) this.label(x - 25, y, '★', { color: '#ffda8a', fontSize: '17px' })
      if (province.industry) this.label(x + 27, y, '▪'.repeat(province.industry), { color: '#f4d393' })
    }

    for (const { id, polygon } of map) {
      for (let edge = 0; edge < polygon.length - 1; edge++) {
        const [a, b] = polygon.slice(edge, edge + 2)
        const contains = point => mapPoint => Math.hypot(point[0] - mapPoint[0], point[1] - mapPoint[1]) < 0.01
        const neighbor = map[id].neighbors.find(other => other > id && owners[other] !== owners[id] &&
          map[other].polygon.some(contains(a)) && map[other].polygon.some(contains(b)))
        if (neighbor === undefined) continue
        g.lineStyle(5, 0x432c2d).lineBetween(...a, ...b)
        g.lineStyle(2, 0xf1b591).lineBetween(...a, ...b)
      }
    }

    g.lineStyle(4, 0x1c2528).strokePoints(coastline, true)
    for (const unit of units) {
      if (unit.order?.kind === 'advance') this.drawOrder(map[unit.location], map[unit.order.target])
    }
    for (const unit of units) {
      const { x, y } = map[unit.location]
      const linked = networks[unit.side].has(unit.location)
      g.fillStyle(0x142127).fillRoundedRect(x - 20, y - 12, 40, 24, 4)
      g.lineStyle(unit.id === this.selected ? 3 : 1.5, unit.id === this.selected ? 0xffe4a5 : 0xc5cec3)
      g.strokeRoundedRect(x - 20, y - 12, 40, 24, 4)
      g.fillStyle(factions[unit.side].color).fillRect(x - 17, y - 8, 4, 16)
      this.label(x + 3, y, String(unit.strength), { fontStyle: 'bold', fontSize: '13px' })
      if (!linked) this.label(x + 17, y - 11, '!', { color: '#ffb377', fontStyle: 'bold' })
    }
  }

  refresh() {
    const unit = this.activeUnit
    const { state } = this
    const linked = unit && supplied(state, 0).has(unit.location)
    const province = map[this.focus ?? unit?.location]
    html.turn.textContent = `${state.turn} / ${lastTurn}`
    html.industry.textContent = `${state.industry} (+${income(state, 0)})`
    html.end.disabled = Boolean(state.result)
    html.supply.setAttribute('aria-pressed', String(this.supplyVisible))
    html.selection.textContent = province?.name ?? 'Приказы армии'
    html.detail.textContent = province
      ? `${factions[state.owners[province.id]].name} · ${province.terrain} · ${supplied(state, state.owners[province.id]).has(province.id) ? 'есть снабжение' : 'отрезана от штаба'}`
      : 'Выберите синюю армию на карте.'
    const advance = unit?.order?.kind === 'advance'
    html.order.textContent = unit
      ? `${map[unit.location].name} · ${unit.strength}/${maxStrength} · ${advance
        ? '→ ' + map[unit.order.target].name : 'оборона +' + unit.entrenchment}`
      : ''
    html.hold.disabled = !unit || Boolean(state.result)
    html.reinforce.disabled = !linked || Boolean(state.result) || unit.strength >= maxStrength ||
      state.industry < reinforceCost
    const messages = state.result ? [state.result, ...state.log] : state.log
    html.log.replaceChildren(...messages.map(message => {
      const item = document.createElement('li')
      item.textContent = message
      return item
    }))
    this.drawMap()
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  width,
  height,
  parent: 'map',
  backgroundColor: '#1d3039',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: Theater,
})
