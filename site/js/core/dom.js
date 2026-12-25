// Small DOM helpers shared by the lab frame, the gallery and the panels.

/** DOM builder: h('button', { class: 'x', onclick }, 'Text', child). */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value === false || value == null) continue;
    if (name.startsWith('on')) el.addEventListener(name.slice(2), value);
    else if (name === 'class') el.className = value;
    else if (name === 'text') el.textContent = value;
    else if (name === 'style') el.style.cssText = value; // the content security policy blocks style attributes
    else if (name === 'html') el.innerHTML = value; // only ever used with text written in this repo
    else el.setAttribute(name, value === true ? '' : value);
  }
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    el.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return el;
}

export const formatDate = (ms) =>
  new Date(ms).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

/** A button that asks "Really?" on the first press and acts on the second. No dialog needed. */
export function confirmButton(label, { confirm = 'Really delete?', ariaLabel, onconfirm, className = 'btn quiet' }) {
  const button = h('button', {
    type: 'button', class: className, 'aria-label': ariaLabel,
    onclick: () => {
      if (button.dataset.armed) {
        onconfirm();
        return;
      }
      button.dataset.armed = '1';
      button.textContent = confirm;
      setTimeout(() => {
        delete button.dataset.armed;
        button.textContent = label;
      }, 3500);
    },
  }, label);
  return button;
}
