export type Scheme = 'light' | 'dark'

export const THEME_STORAGE_KEY = 'userColorSchemePreference'

/** Each scheme's `--background` from styles.css, for the browser's `theme-color`. */
export const THEME_COLORS: Record<Scheme, string> = { light: '#f7f7f8', dark: '#151516' }

/**
 * Puts the resolved `light`/`dark` class on `<html>`, and the matching
 * `theme-color`, before first paint. Serialised to a string because it has to
 * run before any bundle loads; the `change` listener survives `ScriptOnce`
 * removing the `<script>` element, since the closure is what holds it.
 */
export const THEME_INIT_SCRIPT = `(${applyStoredOrSystemScheme.toString()})(${JSON.stringify(THEME_STORAGE_KEY)}, ${JSON.stringify(THEME_COLORS)});`

/** An absent storage key means "follow the OS", so there is no third state. */
function applyStoredOrSystemScheme(storageKey: string, themeColors: Record<Scheme, string>) {
  try {
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    // Not in the root `head()`: once this script changed a server-rendered tag,
    // hydration would add a second one with the server's colour.
    const themeColor = document.createElement('meta')
    themeColor.name = 'theme-color'
    document.head.appendChild(themeColor)

    function apply() {
      let stored: string | null = null
      try {
        stored = localStorage.getItem(storageKey)
      } catch {
        // Private browsing with storage disabled.
      }
      const scheme =
        stored === 'light' || stored === 'dark' ? stored : query.matches ? 'dark' : 'light'
      document.documentElement.classList.remove('light', 'dark')
      document.documentElement.classList.add(scheme)
      themeColor.content = themeColors[scheme]
    }

    apply()
    query.addEventListener('change', apply)
  } catch {
    // matchMedia unavailable; the CSS default scheme stands.
  }
}

/**
 * Watches the class attribute, because it also changes from the `matchMedia`
 * handler inside `THEME_INIT_SCRIPT`, which has no way to call back into React.
 */
export function subscribeToScheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange)

  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class'],
  })

  return () => observer.disconnect()
}

export function getScheme(): Scheme {
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light'
}

/** Matches the `:root` fallback in styles.css, so SSR markup agrees. */
export function getServerScheme(): Scheme {
  return 'light'
}

/**
 * Storing an explicit preference also ends the OS live-following above.
 * `origin` is where the reveal in styles.css grows from.
 */
export function toggleScheme(origin: HTMLElement): void {
  const root = document.documentElement
  const next: Scheme = root.classList.contains('dark') ? 'light' : 'dark'

  const box = origin.getBoundingClientRect()
  const x = box.left + box.width / 2
  const y = box.top + box.height / 2
  // The farthest viewport corner, so the finished circle covers the whole page.
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))
  root.style.setProperty('--theme-reveal-x', `${x}px`)
  root.style.setProperty('--theme-reveal-y', `${y}px`)
  root.style.setProperty('--theme-reveal-radius', `${radius}px`)

  const apply = () => {
    root.classList.remove('light', 'dark')
    root.classList.add(next)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[next])
  }

  if (document.startViewTransition) {
    document.startViewTransition(apply)
  } else {
    apply()
  }

  try {
    localStorage.setItem(THEME_STORAGE_KEY, next)
  } catch {
    // Private browsing with storage disabled: the toggle still works for this
    // page, it just will not persist.
  }
}
