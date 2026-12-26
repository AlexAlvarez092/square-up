function createElement(tag = 'div') {
  return {
    tag,
    dataset: {},
    children: [],
    listeners: {},
    addEventListener(name, callback) { this.listeners[name] = callback; },
    append(...children) {
      for (const child of children) {
        child.parent = this;
        this.children.push(child);
      }
    },
    add(child) { this.append(child); },
    replaceChildren(...children) { this.children = []; this.append(...children); },
    get options() { return this.children; },
    reset() { this.resetCount = (this.resetCount ?? 0) + 1; },
    setAttribute(name, value) { this[name] = value; },
    removeAttribute(name) { delete this[name]; },
    focus() { this.focused = true; },
    querySelector(selector) { return this.querySelectorAll(selector)[0]; },
    querySelectorAll(selector) {
      const inputs = this.children.flatMap((child) => [child, ...child.querySelectorAll(selector)]);
      return inputs.filter((item) => item.tag === 'input'
        && (selector.includes('checkbox') ? item.type === 'checkbox' : item.type === 'text')
        && (!selector.includes(':checked') || item.checked));
    },
    closest(selector) {
      let current = this;
      while (current && `.${current.className}` !== selector) current = current.parent;
      return current;
    },
  };
}

export function installDom(context, path) {
  const previous = { document: globalThis.document, window: globalThis.window, Option: globalThis.Option };
  globalThis.document = { createElement };
  globalThis.window = { location: { pathname: path } };
  globalThis.Option = function Option(text, value) { return Object.assign(createElement('option'), { textContent: text, value }); };
  context.after(() => Object.assign(globalThis, previous));
  const elements = new Proxy({}, {
    get(target, id) { return target[id] ??= createElement(); },
  });
  return elements;
}

export function createTestRunner() {
  const pending = [];
  return {
    run(action) { pending.push(action()); },
    async finish() { await pending.shift(); },
  };
}
