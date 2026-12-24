import {
  CompressOutlined,
  ExpandOutlined,
  ExportOutlined,
  GlobalOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons'
import { usePlatformLocale } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { Button, Segmented, Space, Spin, Tag, Tooltip, Typography } from 'antd'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { useTianxuanAccess } from '../../app/access'
import { findOpsPanelById, type OpsPanelDefinition } from './opsPanels'

let openedPanelIdsSnapshot: readonly string[] = []
const panelStoreListeners = new Set<() => void>()

function emitPanelStore() {
  for (const listener of panelStoreListeners) {
    listener()
  }
}

export const opsPanelSessionStore = {
  subscribe(listener: () => void): () => void {
    panelStoreListeners.add(listener)
    return () => {
      panelStoreListeners.delete(listener)
    }
  },
  getSnapshot(): readonly string[] {
    return openedPanelIdsSnapshot
  },
  ensureOpened(panelId: string): void {
    if (!findOpsPanelById(panelId)) return
    if (openedPanelIdsSnapshot.includes(panelId)) return
    openedPanelIdsSnapshot = [...openedPanelIdsSnapshot, panelId]
    emitPanelStore()
  },
  closePanels(panelIds: readonly string[]): void {
    if (panelIds.length === 0) return
    const removeSet = new Set(panelIds)
    const next = openedPanelIdsSnapshot.filter((id) => !removeSet.has(id))
    if (next.length !== openedPanelIdsSnapshot.length) {
      openedPanelIdsSnapshot = next
      emitPanelStore()
    }
  },
  reset(): void {
    if (openedPanelIdsSnapshot.length > 0) {
      openedPanelIdsSnapshot = []
      emitPanelStore()
    }
  },
}

function SingleOpsPanelIframe({
  panel,
  active,
}: {
  readonly panel: OpsPanelDefinition
  readonly active: boolean
}) {
  const { isEn } = usePlatformLocale()
  const [reloadNonce, setReloadNonce] = useState(0)
  const [loading, setLoading] = useState(true)
  const [immersive, setImmersive] = useState(false)
  const [variantKey, setVariantKey] = useState<string>(panel.variants?.[0]?.key ?? 'default')

  const activeVariant = panel.variants?.find((v) => v.key === variantKey)
  const targetUrl = activeVariant?.url ?? panel.url
  const title = isEn ? panel.labelEn : panel.labelZh
  const category = isEn ? panel.categoryEn : panel.categoryZh
  const sessionNote = isEn ? panel.sessionNoteEn : panel.sessionNoteZh

  return (
    <div
      data-testid={`ops-panel-stage-${panel.id}`}
      style={{
        display: active ? 'flex' : 'none',
        flexDirection: 'column',
        flex: '1 1 0%',
        width: '100%',
        height: '100%',
        minHeight: 0,
        background: '#0f172a',
        position: 'relative',
      }}
    >
      {!immersive ? (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            padding: '6px 12px',
            background: '#ffffff',
            borderBottom: '1px solid #e2e8f0',
            flexShrink: 0,
            flexWrap: 'wrap',
          }}
        >
          <Space size={8} wrap>
            <span
              style={{
                display: 'inline-block',
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: panel.accentColor,
              }}
            />
            <Typography.Text strong style={{ fontSize: 13 }}>
              {title}
            </Typography.Text>
            <Tag color="geekblue" style={{ margin: 0 }}>
              {category}
            </Tag>
            <Typography.Text type="secondary" code style={{ fontSize: 12 }}>
              {targetUrl}
            </Typography.Text>
            <Tooltip title={sessionNote}>
              <Tag
                icon={<SafetyCertificateOutlined />}
                color="success"
                style={{ margin: 0, cursor: 'help' }}
              >
                {isEn ? 'Same-Site Session (*.egon.top)' : '同站会话保持 (*.egon.top)'}
              </Tag>
            </Tooltip>
          </Space>

          <Space size={6} wrap>
            {panel.variants && panel.variants.length > 1 && (
              <Segmented
                size="small"
                value={variantKey}
                onChange={(val) => {
                  setLoading(true)
                  setVariantKey(String(val))
                }}
                options={panel.variants.map((v) => ({
                  value: v.key,
                  label: isEn ? v.labelEn : v.labelZh,
                }))}
              />
            )}
            <Tooltip title={isEn ? 'Reload embedded console' : '刷新内嵌面板'}>
              <Button
                size="small"
                icon={<ReloadOutlined />}
                onClick={() => {
                  setLoading(true)
                  setReloadNonce((n) => n + 1)
                }}
              >
                {isEn ? 'Reload' : '刷新'}
              </Button>
            </Tooltip>
            <Tooltip title={isEn ? 'Hide toolbar for full-height view' : '收起顶栏（沉浸全高视图）'}>
              <Button
                size="small"
                icon={<ExpandOutlined />}
                onClick={() => setImmersive(true)}
              >
                {isEn ? 'Immersive' : '沉浸'}
              </Button>
            </Tooltip>
            <Tooltip
              title={
                isEn
                  ? 'Open in a standalone browser tab (shares the exact same *.egon.top login cookies)'
                  : '在独立浏览器标签页中打开（与内嵌页共享同一份 *.egon.top 登录态）'
              }
            >
              <Button
                size="small"
                type="primary"
                ghost
                icon={<ExportOutlined />}
                href={targetUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                {isEn ? 'Open in New Tab' : '新标签页打开'}
              </Button>
            </Tooltip>
          </Space>
        </div>
      ) : (
        <div
          style={{
            position: 'absolute',
            top: 8,
            right: 12,
            zIndex: 20,
            display: 'flex',
            gap: 6,
            background: 'rgba(15, 23, 42, 0.78)',
            padding: '4px 8px',
            borderRadius: 999,
            backdropFilter: 'blur(6px)',
          }}
        >
          <Button
            size="small"
            type="text"
            style={{ color: '#ffffff', fontSize: 12 }}
            icon={<CompressOutlined />}
            onClick={() => setImmersive(false)}
          >
            {isEn ? 'Show Toolbar' : '展开工具栏'}
          </Button>
          <Button
            size="small"
            type="text"
            style={{ color: '#93c5fd', fontSize: 12 }}
            icon={<ExportOutlined />}
            href={targetUrl}
            target="_blank"
            rel="noopener noreferrer"
          />
        </div>
      )}

      <div style={{ flex: '1 1 0%', minHeight: 0, position: 'relative', width: '100%' }}>
        {loading && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 5,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              background: 'rgba(248, 250, 252, 0.86)',
              pointerEvents: 'none',
            }}
          >
            <Spin size="large" />
            <Space size={6}>
              <GlobalOutlined style={{ color: '#2563eb' }} />
              <Typography.Text type="secondary">
                {isEn ? `Connecting to ${title}...` : `正在加载 ${title}...`}
              </Typography.Text>
            </Space>
          </div>
        )}
        <iframe
          key={`${panel.id}:${variantKey}:${reloadNonce}`}
          src={targetUrl}
          title={title}
          data-testid={`ops-panel-iframe-${panel.id}`}
          allow="clipboard-read; clipboard-write; fullscreen"
          referrerPolicy="strict-origin-when-cross-origin"
          onLoad={() => setLoading(false)}
          style={{
            display: 'block',
            width: '100%',
            height: '100%',
            border: 0,
            background: '#ffffff',
          }}
        />
      </div>
    </div>
  )
}

export function OpsPanelKeepAlivePool({
  activePanelId,
}: {
  readonly activePanelId?: string
}) {
  const { canAccessK8s } = useTianxuanAccess()
  const openedIds = useSyncExternalStore(
    opsPanelSessionStore.subscribe,
    opsPanelSessionStore.getSnapshot,
  )

  useEffect(() => {
    if (canAccessK8s && activePanelId) {
      opsPanelSessionStore.ensureOpened(activePanelId)
    }
  }, [activePanelId, canAccessK8s])

  const effectiveIds =
    canAccessK8s && activePanelId && !openedIds.includes(activePanelId) && findOpsPanelById(activePanelId)
      ? [...openedIds, activePanelId]
      : openedIds

  if (!canAccessK8s || effectiveIds.length === 0) return null

  return (
    <>
      {effectiveIds.map((id) => {
        const panel = findOpsPanelById(id)
        if (!panel) return null
        return (
          <SingleOpsPanelIframe
            key={panel.id}
            panel={panel}
            active={activePanelId === panel.id}
          />
        )
      })}
    </>
  )
}

export function OpsPanelRoutePlaceholder() {
  return <span data-testid="ops-panel-route-active" style={{ display: 'none' }} />
}
