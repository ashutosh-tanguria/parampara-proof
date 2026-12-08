const statusLine = document.querySelector('#status')
const links = document.querySelector('#lessons')
const lesson = document.querySelector('#lesson')
const add = (parent, tag, text) => {
  const element = document.createElement(tag)
  element.textContent = text
  parent.append(element)
  return element
}

async function start() {
  const response = await fetch('/api/lessons', { credentials: 'omit' })
  if (!response.ok) throw new Error('No saved pack')
  const { lessons } = await response.json()
  const list = add(links, 'ul', '')
  const current = () => {
    const id = location.hash.slice(1) || location.pathname.split('/')[2]
    const selected = lessons.find((item) => item.id === id)
    lesson.replaceChildren()
    if (!selected) return
    const heading = add(lesson, 'h2', selected.title)
    heading.tabIndex = -1
    add(lesson, 'p', selected.summary)
    add(lesson, 'h3', 'Materials')
    const materials = add(lesson, 'ul', '')
    selected.materials.forEach((item) => add(materials, 'li', item))
    add(lesson, 'h3', 'Steps')
    const steps = add(lesson, 'ol', '')
    selected.steps.forEach((step) => add(steps, 'li', step))
    add(lesson, 'p', selected.technique_note)
    if (location.hash) heading.focus()
  }
  for (const item of lessons) add(add(list, 'li', ''), 'a', item.title).href = '#' + item.id
  statusLine.textContent = `${lessons.length} public lessons`
  current()
  window.addEventListener('hashchange', current)
}
start().catch(() => {
  statusLine.textContent = 'Connect to the internet, open Learn, then save the lesson pack.'
})
