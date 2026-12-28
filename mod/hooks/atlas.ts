// Atlas with the globe on his back, facing the bars. The globe fills as the context does, and he sinks under it.
const GREY = '#A0A0A0' // reads on light and dark
const RADIUS = 6.2

type Pose = { name: string; from: number; fill: string; globe: [number, number]; head: [number, number]; limbs: [string, number][] }

export const POSES: Pose[] = [
  {
    name: 'Standing',
    from: 0, // standing, the globe like a backpack
    fill: '#4C9A63',
    globe: [7.4, 6.8],
    head: [17.2, 4.7],
    limbs: [
      ['M15.8 8.4 14.6 14.4', 3.6],
      ['M16 8.6 17.6 12.4 12.4 13.6', 1.8],
      ['M14.6 15 16 19 15.4 22.8H17.4', 2.1],
      ['M14.2 15 12.4 19 11 22.8H13', 2.1],
    ],
  },
  {
    name: 'Bent over',
    from: 30, // bent over
    fill: '#4A73C4',
    globe: [6.9, 6.8],
    head: [17.8, 9.6],
    limbs: [
      ['M14.4 11 10 15.4', 3.6],
      ['M14.6 10.8 16.6 7 13.6 5.2', 1.8],
      ['M10 15.8 14.8 17.6 13.6 22.8H15.6', 2.1],
      ['M9.8 15.8 10.8 19.2 7.8 22.8H9.8', 2.1],
    ],
  },
  {
    name: 'Kneeling',
    from: 60, // on one knee
    fill: '#D9B23A',
    globe: [10.8, 6.6],
    head: [17.4, 14.2],
    limbs: [
      ['M14.2 14.4 8.4 18.4', 3.6],
      ['M14.4 14 17.6 10.4 16.6 8.6', 1.8],
      ['M8.6 18.8 14.8 18.6 15.2 22.8H17.2', 2.1],
      ['M8.2 19 9.4 22.8H3.8', 2.1],
    ],
  },
  {
    name: 'Flat',
    from: 85, // flat on the ground under it
    fill: '#D9642F',
    globe: [10.4, 12.6],
    head: [18.6, 19.6],
    limbs: [
      ['M7 20.6H14.6', 3.4],
      ['M6.6 21.4 1.4 22.8', 2.1],
      ['M14.6 21.4 17.4 22.9H22.4', 1.8],
    ],
  },
]

export const poseOf = (percent: number) => POSES.findLast(p => percent >= p.from) ?? POSES[0]!

export const atlas = (percent: number) => {
  const full = Math.min(100, Math.max(0, percent))
  const pose = poseOf(full)
  const [x, y] = pose.globe
  const height = (2 * RADIUS * full) / 100
  const limbs = pose.limbs.map(([d, width]) => `<path d="${d}" stroke-width="${width}"/>`).join('')
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">' +
    `<clipPath id="globe"><circle cx="${x}" cy="${y}" r="${RADIUS}"/></clipPath>` +
    `<circle cx="${x}" cy="${y}" r="${RADIUS}" fill="#808080" fill-opacity="0.28"/>` +
    `<rect clip-path="url(#globe)" x="${(x - RADIUS).toFixed(2)}" y="${(y + RADIUS - height).toFixed(2)}" width="${2 * RADIUS}" height="${height.toFixed(2)}" fill="${pose.fill}"/>` +
    `<circle cx="${x}" cy="${y}" r="${RADIUS - 0.45}" fill="none" stroke="${GREY}" stroke-width="0.9"/>` +
    `<circle cx="${pose.head[0]}" cy="${pose.head[1]}" r="1.8" fill="${GREY}"/>` +
    `<g fill="none" stroke="${GREY}" stroke-linecap="round" stroke-linejoin="round">${limbs}</g></svg>`
  )
}
