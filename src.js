import Phaser from 'phaser'

const layout = ['BBRR', 'BRRR', 'BRRR']
const status = document.querySelector('#status')

class Campaign extends Phaser.Scene {
  create() {
    this.turns = 6
    this.provinces = layout.flatMap((row, y) =>
      [...row].map((side, x) => {
        const tile = this.add.rectangle(86 + x * 164, 53 + y * 92, 156, 84)
          .setInteractive({ useHandCursor: true })
        const province = { x, y, side, tile }
        tile.on('pointerdown', () => this.advance(province))
        return province
      }),
    )
    document.querySelector('#restart').onclick = () => this.scene.restart()
    this.renderMap()
  }

  advance(province) {
    if (this.turns === 0 || province.side === 'B') return
    const adjacent = this.provinces.some(other =>
      other.side === 'B' &&
      Math.abs(other.x - province.x) + Math.abs(other.y - province.y) === 1,
    )
    if (!adjacent) {
      status.textContent = 'Выбери красную провинцию, которая граничит с синей.'
      return
    }

    province.side = 'B'
    this.turns -= 1
    // The first advance across the middle row rallies the local neutral garrison.
    if (province.x === 1 && province.y === 1) {
      this.provinces.find(other => other.x === 2 && other.y === 1).side = 'B'
    }
    if (province.x === 2 && province.y === 0) {
      this.provinces.find(other => other.x === 3 && other.y === 0).side = 'B'
    }
    this.renderMap()
  }

  renderMap() {
    for (const { x, y, side, tile } of this.provinces) {
      tile.setFillStyle(side === 'B' ? 0x377aaf : 0xad5766)
      const isJunction = (x === 1 && y === 1) || (x === 2 && y === 0)
      tile.setStrokeStyle(isJunction ? 4 : 1, isJunction ? 0xf6d386 : 0x26374a)
    }
    const remaining = this.provinces.filter(({ side }) => side === 'R').length
    if (remaining === 0) status.textContent = 'Победа! Все провинции под твоим контролем.'
    else if (this.turns === 0) status.textContent = 'Ходы закончились. Попробуй сначала взять золотые узлы.'
    else status.textContent = `Ходов осталось — ${this.turns}. Золотые узлы могут дать соседнюю провинцию.`
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  width: 668,
  height: 286,
  parent: 'map',
  backgroundColor: '#172435',
  scene: Campaign,
})
