export const el = (id: string) => document.getElementById(id)!
export const select = (id: string) => el(id) as HTMLSelectElement
export const dialog = el('dialog') as HTMLDialogElement
export function options(id: string, names: readonly string[], val: string) {
  const box = select(id)
  box.innerHTML = names.map((n) => '<option>' + n + '</option>').join('')
  box.value = val
}
// Preserve active controls across ticks so clicks and tooltips survive counter updates.
function patch(current: Node, next: Node) {
  if (current.isEqualNode(next)) return
  if (current.nodeName !== next.nodeName) {
    current.parentNode!.replaceChild(next, current)
    return
  }
  if (current.nodeType === Node.TEXT_NODE) {
    current.nodeValue = next.nodeValue
    return
  }
  if (current instanceof Element && next instanceof Element) {
    for (const name of current.getAttributeNames())
      if (!next.hasAttribute(name)) current.removeAttribute(name)
    for (const attr of next.attributes)
      if (current.getAttribute(attr.name) !== attr.value) current.setAttribute(attr.name, attr.value)
  }
  const children = [...next.childNodes]
  children.forEach((child, i) => {
    if (current.childNodes[i]) patch(current.childNodes[i], child)
    else current.appendChild(child)
  })
  while (current.childNodes.length > children.length) current.removeChild(current.lastChild!)
}
const rendered = new Map<string, string>()
export function update(id: string, html: string) {
  const node = el(id)
  if (rendered.get(id) !== html) {
    const fragment = node.cloneNode(false) as HTMLElement
    fragment.innerHTML = html
    patch(node, fragment)
    rendered.set(id, html)
  }
}
