import { factions, map, startingUnits } from './scenario.js'

export const lastTurn = 12
export const maxStrength = 12
export const reinforceCost = 3
export const terrainDefense = { 'равнина': 1, 'лес': 1.15, 'горы': 1.35, 'город': 1.25 }

export function newCampaign() {
  return {
    turn: 1,
    industry: 5,
    owners: map.map(({ owner }) => owner),
    units: startingUnits.map(([location, strength], id) => ({
      id, location, strength, side: map[location].owner, entrenchment: 0, order: null,
    })),
    log: ['Штаб Рин на связи. Разверните армии и удерживайте Астерхольм.'],
    result: '',
  }
}

export function supplied(state, side) {
  const { hq } = factions[side]
  if (state.owners[hq] !== side) return new Set()
  const reachable = new Set([hq])
  for (const id of reachable) {
    for (const neighbor of map[id].neighbors) {
      if (state.owners[neighbor] === side) reachable.add(neighbor)
    }
  }
  return reachable
}

export function income(state, side) {
  const network = supplied(state, side)
  return map.reduce((total, province) => total + (network.has(province.id) ? province.industry : 0), 0)
}

export const unitAt = (state, location) => state.units.find(unit => unit.location === location)

export function canAdvance(state, unit, target) {
  return map[unit.location].neighbors.includes(target) && unitAt(state, target)?.side !== unit.side
}

function aiOrder(state, unit) {
  const options = map[unit.location].neighbors.filter(target => canAdvance(state, unit, target))
  const enemy = options.filter(target => state.owners[target] !== unit.side)
  const score = target => (map[target].industry * 2) +
    (factions.some(({ hq }) => hq === target) ? 8 : 0) -
    (unitAt(state, target)?.strength ?? 0) * terrainDefense[map[target].terrain]
  enemy.sort((a, b) => score(b) - score(a))
  const target = enemy[0]
  if (target !== undefined && unit.strength >= 4 && (!unitAt(state, target) || score(target) + unit.strength >= 2)) {
    return { kind: 'advance', target }
  }
  const towardFront = options.find(id => state.owners[id] === unit.side &&
    map[id].neighbors.some(neighbor => state.owners[neighbor] !== unit.side))
  return towardFront === undefined ? { kind: 'hold' } : { kind: 'advance', target: towardFront }
}

export function resolveTurn(state) {
  if (state.result) return
  const report = []
  const network = factions.map((_, side) => supplied(state, side))
  const queue = state.units.map(unit => ({
    unit, order: unit.side === 0 ? unit.order ?? { kind: 'hold' } : aiOrder(state, unit),
  }))

  for (const { unit, order } of queue) {
    if (order.kind === 'hold') unit.entrenchment = Math.min(3, unit.entrenchment + 1)
  }

  // Rotate initiative so that each faction gets the first move equally often.
  const initiative = (state.turn - 1) % factions.length
  const rank = side => (side - initiative + factions.length) % factions.length
  queue.sort((a, b) => rank(a.unit.side) - rank(b.unit.side) || b.unit.strength - a.unit.strength)
  const disrupted = new Set()
  for (const { unit, order } of queue) {
    if (order.kind !== 'advance' || disrupted.has(unit.id) || !canAdvance(state, unit, order.target)) continue
    const { target } = order
    const defender = unitAt(state, target)
    const wasEnemy = state.owners[target] !== unit.side
    const province = map[target].name
    if (defender) {
      const attack = unit.strength * (network[unit.side].has(unit.location) ? 1 : 0.55)
      const defense = (defender.strength + defender.entrenchment) * terrainDefense[map[target].terrain] *
        (network[defender.side].has(target) ? 1 : 0.65)
      const won = attack > defense
      unit.strength = Math.max(1, unit.strength - (won ? 2 : 3))
      defender.strength -= won ? 4 : 2
      unit.entrenchment = 0
      if (defender.strength <= 0) {
        state.units = state.units.filter(other => other !== defender)
        disrupted.add(defender.id)
      } else if (won) {
        const retreat = map[target].neighbors.find(id => state.owners[id] === defender.side && !unitAt(state, id))
        if (retreat === undefined) state.units = state.units.filter(other => other !== defender)
        else {
          defender.location = retreat
          defender.entrenchment = 0
        }
        disrupted.add(defender.id)
      }
      if (!won && defender.strength > 0) {
        report.push(`${province}: наступление отбито.`)
        continue
      }
    }
    unit.location = target
    unit.entrenchment = 0
    state.owners[target] = unit.side
    if (wasEnemy) report.push(`${province} переходит под контроль фракции «${factions[unit.side].name}».`)
  }

  const nextNetwork = factions.map((_, side) => supplied(state, side))
  for (const unit of state.units) {
    unit.order = null
    if (!nextNetwork[unit.side].has(unit.location)) {
      unit.strength = Math.max(1, unit.strength - 1)
      report.push(`${map[unit.location].name}: армия отрезана от снабжения.`)
    } else if (unit.side !== 0 && map[unit.location].industry > 0) {
      unit.strength = Math.min(maxStrength, unit.strength + 1)
    }
  }

  state.industry += income(state, 0)
  state.log = report.length ? report : ['Линия фронта без изменений.']
  const captured = factions.slice(1).filter(({ hq }) => state.owners[hq] === 0).length
  if (state.owners[factions[0].hq] !== 0) state.result = 'Поражение · Астерхольм пал'
  else if (captured === 2) state.result = 'Победа · оба чужих штаба взяты'
  else if (state.turn === lastTurn) {
    state.result = captured ? 'Победа · чужой штаб удержан' : 'Поражение · время операции вышло'
  } else state.turn++
}

export function reinforce(state, unit) {
  if (state.result || !unit || unit.side !== 0 || unit.strength >= maxStrength ||
      state.industry < reinforceCost || !supplied(state, 0).has(unit.location)) return false
  unit.strength = Math.min(maxStrength, unit.strength + 3)
  state.industry -= reinforceCost
  return true
}
