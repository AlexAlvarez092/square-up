export function createActionRunner({ document, language, showError, Observer = MutationObserver }) {
  const disabled = new Map();
  let pending = 0;
  const observer = new Observer((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.matches('button')) disable(node);
        for (const button of node.querySelectorAll('button')) disable(button);
      }
    }
  });

  function disable(element) {
    if (!disabled.has(element)) disabled.set(element, element.disabled);
    element.disabled = true;
  }

  return async function run(action, failureKey) {
    if (pending === 0) observer.observe(document, { childList: true, subtree: true });
    pending += 1;
    for (const button of document.querySelectorAll('button')) disable(button);
    disable(language);
    try {
      await action();
    } catch (error) {
      showError(failureKey, error);
    } finally {
      pending -= 1;
      if (pending === 0) {
        observer.disconnect();
        for (const [element, wasDisabled] of disabled) element.disabled = wasDisabled;
        disabled.clear();
      }
    }
  };
}
