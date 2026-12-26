export function createNotifications(container, messages) {
  function translate(message) {
    message.textContent = messages()[message.dataset.notificationMessage]
      .replace('{min}', message.dataset.min ?? '');
  }

  return {
    show(key, type, { min } = {}) {
      const document = container.ownerDocument;
      const notification = document.createElement('div');
      notification.className = `notification notification--${type}`;
      notification.setAttribute('role', type === 'error' ? 'alert' : 'status');

      const icon = document.createElement('span');
      icon.className = 'notification__icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = { success: '✓', error: '!', info: 'i' }[type];

      const message = document.createElement('span');
      message.className = 'notification__message';
      message.dataset.notificationMessage = key;
      if (min !== undefined) message.dataset.min = String(min);
      translate(message);

      const close = document.createElement('button');
      close.className = 'notification__close';
      close.type = 'button';
      close.dataset.notificationClose = '';
      close.setAttribute('aria-label', messages().dismissNotification);
      close.textContent = '×';

      notification.append(icon, message, close);
      container.prepend(notification);
      const timer = setTimeout(() => notification.remove(), 5000);
      close.addEventListener('click', () => {
        clearTimeout(timer);
        notification.remove();
      });
    },
    refresh() {
      for (const message of container.querySelectorAll('[data-notification-message]')) {
        translate(message);
      }
      for (const button of container.querySelectorAll('[data-notification-close]')) {
        button.setAttribute('aria-label', messages().dismissNotification);
      }
    },
  };
}
