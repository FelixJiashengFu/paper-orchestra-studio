window.__ModuleLoader__.load({
  id: 'dsh-paper-orchestra-studio',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const STR = {
      zh: {
        panel: 'PaperOrchestra',
        title: 'PaperOrchestra Studio',
        workbench: '工作台',
        toolTree: '工具树',
        refresh: '刷新',
        tools: '个工具',
        skills: '个技能',
        hostUnavailable: 'PaperOrchestra Studio 后端面板路由未就绪',
        hostHint: '请确认 DSH 插件 `dsh-paper-orchestra-studio` 已启用并重启 DeepSeek Harness，或运行 `/po-status` 查看诊断详情。',
        retry: '重新检测',
      },
      en: {
        panel: 'PaperOrchestra',
        title: 'PaperOrchestra Studio',
        workbench: 'Workbench',
        toolTree: 'Tool Tree',
        refresh: 'Refresh',
        tools: 'tools',
        skills: 'skills',
        hostUnavailable: 'PaperOrchestra Studio host route is not ready',
        hostHint: 'Ensure the `dsh-paper-orchestra-studio` bundle is enabled and restart DeepSeek Harness, or run `/po-status` for diagnostics.',
        retry: 'Retry',
      },
    }

    const RPC_PROXY_METHODS = new Set([
      'tools/call',
      'tools/list',
      'resources/read',
      'resources/list',
      'prompts/list',
      'ping',
    ])

    let CTX = null

    function lang() {
      try {
        const active = CTX?.locale?.getSnapshot?.().active
        if (typeof active === 'string' && active.toLowerCase().startsWith('en')) return 'en'
      } catch {
        // Fall through to zh
      }
      return 'zh'
    }

    const t = (key) => STR[lang()][key] ?? STR.zh[key] ?? key

    function PanelIcon({ size = 20 }) {
      return h(
        'svg',
        {
          viewBox: '0 0 24 24',
          width: size,
          height: size,
          'aria-hidden': true,
          focusable: false,
        },
        h('path', {
          d: 'M10.5 5.5H17v2h-5v12h-1.8v-4.5C7.4 15 5.5 13.1 5.5 10.3c0-2.9 2.1-4.8 5-4.8z',
          fill: 'currentColor',
        }),
        h('path', {
          d: 'M15.8 4.2l1.6 0.1-1 15.2h-1.7l1.1-15.3z',
          fill: 'currentColor',
        }),
      )
    }

    function routeUrl(relPath) {
      const clean = String(relPath || '').replace(/^\/+/, '')
      try {
        if (typeof window !== 'undefined' && window.location?.protocol === 'dsh-app:') {
          return new URL(`/${clean}`, window.location.origin).href
        }
        const base = new URL(document.baseURI || 'http://dsh.internal/')
        base.search = ''
        base.hash = ''
        if (!base.pathname.endsWith('/')) base.pathname += '/'
        return new URL(clean, base.href).href
      } catch {
        return `/${clean}`
      }
    }

    function detectTheme() {
      try {
        const el = document.documentElement
        if (el?.dataset?.theme === 'dark' || el?.classList?.contains('dark')) return 'dark'
        if (el?.dataset?.theme === 'light') return 'light'
        if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
          return 'dark'
        }
      } catch {
        // Default light
      }
      return 'light'
    }

    function WorkbenchPanel() {
      const [tab, setTab] = React.useState('workbench')
      const [reloadKey, setReloadKey] = React.useState(0)
      const [theme, setTheme] = React.useState(detectTheme)
      const [healthError, setHealthError] = React.useState('')
      const [health, setHealth] = React.useState(null)
      const iframeRef = React.useRef(null)
      const pendingInput = React.useRef(null)

      React.useEffect(() => {
        let cancelled = false
        setHealthError('')
        if (typeof fetch !== 'function') return undefined

        fetch(routeUrl('paper-orchestra-studio/health'), { cache: 'no-store' })
          .then(async (resp) => {
            if (cancelled) return
            if (!resp.ok) {
              const body = await resp.text().catch(() => '')
              if (cancelled) return
              setHealthError(`HTTP ${resp.status}${body ? `: ${body.slice(0, 160)}` : ''}`)
              return
            }
            const ct = resp.headers?.get?.('content-type') || ''
            if (ct && !ct.includes('json')) {
              setHealthError(`Unexpected content-type: ${ct}`)
              return
            }
            const data = await resp.json().catch(() => null)
            if (cancelled) return
            if (!data || data.ok !== true) {
              setHealthError('Health endpoint returned invalid payload')
            } else {
              setHealth(data)
            }
          })
          .catch((err) => {
            if (!cancelled) {
              setHealthError(err instanceof Error ? err.message : String(err))
            }
          })

        return () => {
          cancelled = true
        }
      }, [reloadKey])

      React.useEffect(() => {
        const syncTheme = () => {
          const next = detectTheme()
          setTheme(next)
          const target = iframeRef.current?.contentWindow
          if (target) {
            target.postMessage(
              { jsonrpc: '2.0', method: 'ui/notifications/host-context-changed', params: { theme: next } },
              window.location.origin,
            )
          }
        }

        let observer = null
        if (typeof MutationObserver !== 'undefined' && document.documentElement) {
          observer = new MutationObserver(syncTheme)
          observer.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ['class', 'data-theme'],
          })
        }

        const media = typeof window.matchMedia === 'function'
          ? window.matchMedia('(prefers-color-scheme: dark)')
          : null
        media?.addEventListener?.('change', syncTheme)

        return () => {
          observer?.disconnect()
          media?.removeEventListener?.('change', syncTheme)
        }
      }, [])

      React.useLayoutEffect(() => {
        const origin = window.location.origin
        const reply = (target, id, payload) => {
          if (target !== iframeRef.current?.contentWindow || id === undefined) return
          target.postMessage({ jsonrpc: '2.0', id, ...payload }, origin)
        }

        const onMessage = async (event) => {
          const frameWin = iframeRef.current?.contentWindow
          if (!frameWin || event.source !== frameWin || event.origin !== origin) return
          const msg = event.data
          if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return

          // The new MCP App installs its tool-input handler during initialization.
          if (msg.method === 'ui/notifications/initialized' && pendingInput.current) {
            frameWin.postMessage({
              jsonrpc: '2.0',
              method: 'ui/notifications/tool-input',
              params: { arguments: pendingInput.current },
            }, origin)
            pendingInput.current = null
          }

          // Notifications carry no id and expect no reply.
          if (!Object.hasOwn(msg, 'id')) return

          const { id, method, params } = msg
          if (method === 'ui/initialize') {
            reply(frameWin, id, {
              result: {
                protocolVersion: params?.protocolVersion || '2026-01-26',
                hostInfo: { name: 'DeepSeek Harness', version: '0.3.0' },
                hostCapabilities: { openLinks: {}, serverTools: {}, serverResources: {} },
                hostContext: { theme: detectTheme(), displayMode: 'fullscreen' },
              },
            })
            return
          }

          if (method === 'ui/request-display-mode') {
            reply(frameWin, id, { result: { mode: 'fullscreen' } })
            return
          }

          if (method === 'ui/open-link') {
            try {
              const parsed = new URL(String(params?.url || ''))
              if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
                reply(frameWin, id, { error: { code: -32602, message: 'Unsupported URL scheme' } })
                return
              }
              window.open(parsed.href, '_blank', 'noopener,noreferrer')
              reply(frameWin, id, { result: {} })
            } catch (err) {
              reply(frameWin, id, { error: { code: -32602, message: String(err) } })
            }
            return
          }

          if (RPC_PROXY_METHODS.has(method)) {
            try {
              const resp = await fetch(routeUrl('paper-orchestra-studio/rpc'), {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ id, method, params: params ?? {} }),
              })
              const rawText = await resp.text()
              let data = null
              try {
                data = rawText ? JSON.parse(rawText) : null
              } catch {
                data = null
              }
              if (!resp.ok) {
                reply(frameWin, id, {
                  error: {
                    code: data?.error?.code ?? -32603,
                    message: data?.error?.message || `HTTP ${resp.status}: ${rawText.slice(0, 200)}`,
                  },
                })
                return
              }
              if (data && typeof data === 'object' && ('result' in data || 'error' in data)) {
                if (frameWin !== iframeRef.current?.contentWindow) return
                reply(frameWin, id, data.error ? { error: data.error } : { result: data.result })
                // These tools return a view description. DSH owns the iframe
                // and must display it, including the requested Workbench tab.
                if (method === 'tools/call' && data.result && !data.result.isError) {
                  const next = params?.name === 'po_open_tool_tree' ? 'tool-tree'
                    : params?.name === 'po_open_workbench' ? 'workbench' : null
                  if (next && next !== tab) {
                    pendingInput.current = params.arguments ?? {}
                    setTab(next)
                  }
                }
              } else {
                reply(frameWin, id, { error: { code: -32603, message: 'Invalid RPC proxy response' } })
              }
            } catch (err) {
              reply(frameWin, id, { error: { code: -32603, message: String(err) } })
            }
            return
          }

          reply(frameWin, id, { error: { code: -32601, message: `Unsupported UI method: ${method}` } })
        }

        window.addEventListener('message', onMessage)
        return () => window.removeEventListener('message', onMessage)
      }, [tab])

      const dark = theme === 'dark'
      const barBg = dark ? '#111622' : '#f8f7f4'
      const barBorder = dark ? '#263044' : '#e2dfd7'
      const titleColor = dark ? '#e5e9f2' : '#1f2937'
      const mutedColor = dark ? '#9aa6bf' : '#4b5563'
      const activeBg = dark ? '#2b4a70' : '#2b4a70'
      const activeText = '#f6f3ec'
      const inactiveBg = dark ? '#1b2335' : '#ece8df'
      const serverLabel = (name, label) => {
        const status = health?.mcpServers?.find((server) => server.name === name)?.status
        if (!status) return null
        const detail = status.state === 'connected' && Number.isInteger(status.toolCount)
          ? `${status.toolCount} ${t('tools')}`
          : status.state
        return h('span', null, label, ' · ', detail)
      }

      const tabBtn = (key, label) => {
        const active = tab === key
        return h(
          'button',
          {
            type: 'button',
            onClick: () => {
              pendingInput.current = null
              setTab(key)
            },
            'aria-pressed': active,
            style: {
              border: 'none',
              borderRadius: '6px',
              padding: '4px 10px',
              fontSize: '12px',
              fontWeight: 600,
              cursor: 'pointer',
              background: active ? activeBg : inactiveBg,
              color: active ? activeText : mutedColor,
            },
          },
          label,
        )
      }

      const src = routeUrl(
        tab === 'tool-tree' ? 'paper-orchestra-studio/tool-tree' : 'paper-orchestra-studio/workbench',
      )

      return h(
        'div',
        {
          style: {
            display: 'flex',
            flexDirection: 'column',
            width: '100%',
            height: '100%',
            minWidth: 0,
            containerType: 'inline-size',
            fontFamily: 'system-ui, -apple-system, sans-serif',
            background: dark ? '#0e131d' : '#ffffff',
          },
        },
        h('div', { style: { flexShrink: 0, background: barBg } },
          h(
            'div',
            {
              style: {
                height: '40px',
                flexShrink: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0 12px',
                background: barBg,
                borderBottom: `1px solid ${barBorder}`,
                gap: '8px',
              },
            },
            h(
              'div',
              { style: { display: 'flex', alignItems: 'center', gap: '8px' } },
              h(
                'span',
                { className: 'po-dsh-title', style: { fontSize: '13px', fontWeight: 600, color: titleColor } },
                t('title'),
              ),
              tabBtn('workbench', t('workbench')),
              tabBtn('tool-tree', t('toolTree')),
            ),
            h(
              'button',
              {
                type: 'button',
                onClick: () => setReloadKey((k) => k + 1),
                style: {
                  border: `1px solid ${barBorder}`,
                  borderRadius: '6px',
                  padding: '3px 10px',
                  fontSize: '12px',
                  cursor: 'pointer',
                  background: 'transparent',
                  color: mutedColor,
                },
              },
              t('refresh'),
            ),
          ),
          // Reserve space for DSH's floating Recent Deliverables control only
          // when it is present. Do not move or hide another plugin's button.
          h('style', null, `
            .po-dsh-status { display: none }
            @container (max-width: 450px) {
              .po-dsh-title, .po-dsh-status > * { display: none !important }
            }
            body:has(.rd-root[data-layout="floating"]) .po-dsh-status {
              display: flex; justify-content: space-between; align-items: center;
              height: 54px; padding: 0 12px; font-size: 12px;
            }
          `),
          h('div', { className: 'po-dsh-status', style: { color: mutedColor } },
            serverLabel('paper_orchestra', 'MCP'),
            h('div', { style: { display: 'flex', gap: '16px' } },
              serverLabel('paper_orchestra_bridge', 'Studio MCP'),
              health?.skillCount ? h('span', null, `${health.skillCount} ${t('skills')}`) : null,
            ),
          ),
        ),
        h(
          'div',
          { style: { position: 'relative', flex: 1, minHeight: 0 } },
          healthError
            ? h(
                'div',
                {
                  role: 'alert',
                  style: {
                    position: 'absolute',
                    inset: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '24px',
                    background: dark ? '#0e131d' : '#f2f3ee',
                    color: titleColor,
                  },
                },
                h(
                  'div',
                  {
                    style: {
                      maxWidth: '460px',
                      width: '100%',
                      padding: '20px',
                      borderRadius: '10px',
                      background: barBg,
                      border: `1px solid ${barBorder}`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '10px',
                    },
                  },
                  h('div', { style: { fontSize: '15px', fontWeight: 600 } }, t('hostUnavailable')),
                  h(
                    'div',
                    {
                      style: {
                        fontSize: '12px',
                        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
                        color: dark ? '#fca5a5' : '#b91c1c',
                        wordBreak: 'break-word',
                      },
                    },
                    healthError,
                  ),
                  h('div', { style: { fontSize: '13px', color: mutedColor, lineHeight: 1.5 } }, t('hostHint')),
                  h(
                    'div',
                    { style: { display: 'flex', justifyContent: 'flex-end', marginTop: '4px' } },
                    h(
                      'button',
                      {
                        type: 'button',
                        onClick: () => setReloadKey((k) => k + 1),
                        style: {
                          border: 'none',
                          borderRadius: '6px',
                          padding: '6px 14px',
                          fontSize: '12px',
                          fontWeight: 600,
                          cursor: 'pointer',
                          background: activeBg,
                          color: activeText,
                        },
                      },
                      t('retry'),
                    ),
                  ),
                ),
              )
            : h('iframe', {
                key: `${tab}:${reloadKey}`,
                ref: iframeRef,
                src,
                title: t('title'),
                style: {
                  position: 'absolute',
                  inset: 0,
                  display: 'block',
                  width: '100%',
                  height: '100%',
                  border: 0,
                  background: dark ? '#0e131d' : '#f2f3ee',
                },
              }),
        ),
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        CTX = ctx
        ctx.slots.inject('sidebar.panellist', () =>
          ctx.slots.register(
            {
              name: 'sidebar.panellist',
              id: 'paper-orchestra-studio',
              order: 35,
              label: () => t('panel'),
            },
            PanelIcon,
          ),
        )
        ctx.slots.inject('main', () =>
          ctx.slots.register(
            {
              name: 'main',
              key: 'paper-orchestra-studio',
            },
            WorkbenchPanel,
          ),
        )
      },
    }
  },
})
