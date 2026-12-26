export function groupRouteFor(path) {
  const match = /^\/groups\/([0-9a-f-]{36})(?:\/expenses\/(new|([0-9a-f-]{36})\/edit))?$/i.exec(path);
  const paymentMatch = /^\/groups\/([0-9a-f-]{36})\/payments\/(new|([0-9a-f-]{36})\/edit)$/i.exec(path);
  return paymentMatch ? { groupId: paymentMatch[1], kind: 'payment', ...(paymentMatch[3] && { paymentId: paymentMatch[3] }) }
    : match ? { groupId: match[1], kind: match[2] ? 'expense' : 'group', expenseId: match[3] } : null;
}

export function isPlainLeftClick(event) {
  return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}
