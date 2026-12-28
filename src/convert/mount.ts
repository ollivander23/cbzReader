import { createApp } from 'vue'
import { i18n } from '../i18n'
import ConvertApp from './ConvertApp.vue'

/**
 * Replaces the prerendered converter shell with the interactive app. Without
 * JavaScript the shell still explains the tool and offers the file input, but
 * conversion itself needs the client bundle.
 */
export function mountConverter(host: HTMLElement, files?: File[] | null): void {
  host.innerHTML = ''
  host.dataset.mounted = 'true'
  createApp(ConvertApp, { initialFiles: files ?? [] }).use(i18n).mount(host)
}
