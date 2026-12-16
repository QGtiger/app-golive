/** 全局设置页（/settings）：连接配置与凭据管理 */
import { useState } from 'react'
import { ChevronLeft } from 'lucide-react'
import { settingsSchema, type Settings } from '@golive/core'
import { api } from '../../api'
import { useApp } from '../../appModel'

export default function SettingsPage() {
  const { settings, hint, persistSettings, dismissHint, goHome } = useApp()
  const [draft, setDraft] = useState<Settings | null>(settings)
  const [error, setError] = useState<string | null>(null)
  // 保存成功的即时反馈：按钮短暂变为“已保存”
  const [saved, setSaved] = useState(false)
  // 保存前探测进行中：禁用保存按钮避免重复点击
  const [probing, setProbing] = useState(false)

  if (!settings || !draft) return null
  const set = (patch: Partial<Settings>) => setDraft(prev => (prev ? { ...prev, ...patch } : prev))

  // 保存 = zod 校验 → 连接探测（8s 超时）→ 落盘。全链路 try/finally：
  // 任何一步抛错（含 IPC 通道异常）都保证按钮退出探测态，不会永久转圈
  const submit = async () => {
    setError(null)
    let parsed: Settings
    try {
      parsed = settingsSchema.parse(draft)
    } catch (reason) {
      setError((reason as Error).message)
      return
    }
    setProbing(true)
    try {
      // preload 未随应用重启时（渲染层热更新、桥接层仍旧），探测方法不存在——提示重启而不是裸报错
      if (typeof api.probeConnection !== 'function') {
        setError('应用组件版本不一致：请完全退出 GoLive 并重新启动后重试')
        return
      }
      const result = await api.probeConnection(parsed)
      if (!result.ok) {
        setError(result.message)
        return
      }
      await persistSettings(parsed)
      setSaved(true)
      window.setTimeout(() => setSaved(false), 2000)
    } catch (reason) {
      setError((reason as Error).message)
    } finally {
      setProbing(false)
    }
  }

  return (
    <>
      <header className="header">
        <div className="back-row" style={{ padding: 0 }}>
          <button
            onClick={() => {
              dismissHint()
              goHome()
            }}
          >
            <ChevronLeft size={17} />
            返回
          </button>
        </div>
        <span className="view-title">全局设置</span>
        <div style={{ width: 28 }} />
      </header>
      <div className="content">
        {hint && <div className="banner info">{hint}</div>}
        {error && <div className="banner error">{error}</div>}

        <div className="field">
          <label>网关 API 基础地址</label>
          <input
            type="text"
            placeholder="https://<某应用>.lightfish.top"
            value={draft.apiUrl}
            onChange={event => set({ apiUrl: event.target.value })}
          />
          <span className="note">填前端网关域名（管理接口所在），保存时会自动探测；api.lightfish.top 是 API 数据网关，不在这里用</span>
        </div>

        <div className="field">
          <label>管理令牌（ADMIN_TOKEN）</label>
          <input
            type="text"
            placeholder="服务端 .env 里的 ADMIN_TOKEN"
            value={draft.adminToken}
            onChange={event => set({ adminToken: event.target.value })}
          />
          <span className="note">发布登记接口必需；与网页管理后台使用同一个令牌，明文保存在本机 golive.json</span>
        </div>

        <div className="field">
          <label>线上数据库连接串（可选）</label>
          <input
            type="text"
            placeholder="postgres://用户:密码@主机:5432/库名"
            value={draft.databaseUrl}
            onChange={event => set({ databaseUrl: event.target.value })}
          />
          <span className="note">发布脚本阶段作为 DATABASE_URL 注入，是迁移的目标库——本地开发连开发库，发布统一进这里填的线上库。所有项目共用；带库的应用才需要。注意：项目 lightfish-server.config.js 里不要写 databaseUrl（它的优先级更高，会覆盖这里）。密码明文存本机 golive.json</span>
        </div>

        <div className="field">
          <label>OSS Region</label>
          <input type="text" placeholder="oss-cn-hangzhou" value={draft.region} onChange={event => set({ region: event.target.value })} />
        </div>

        <div className="field">
          <label>OSS Bucket</label>
          <input type="text" value={draft.bucket} onChange={event => set({ bucket: event.target.value })} />
        </div>

        <div className="field">
          <label>OSS AccessKey ID</label>
          <input type="text" value={draft.accessKeyId} onChange={event => set({ accessKeyId: event.target.value })} />
        </div>

        <div className="field">
          <label>OSS AccessKey Secret</label>
          <input type="text" value={draft.accessKeySecret} onChange={event => set({ accessKeySecret: event.target.value })} />
          <span className="note">明文保存在本机 golive.json，与 AccessKey ID 一样可直接编辑</span>
        </div>

        <div className="field">
          <label>OSS/CDN 公共访问根地址</label>
          <input type="text" placeholder="https://static.example.com" value={draft.publicBaseUrl} onChange={event => set({ publicBaseUrl: event.target.value })} />
        </div>

        <div className="field">
          <label>默认域名后缀</label>
          <input type="text" value={draft.domainSuffix} onChange={event => set({ domainSuffix: event.target.value })} />
          <span className="note">为新项目建议访问域名</span>
        </div>

        <div className="field">
          <label>访问协议</label>
          <select value={draft.protocol} onChange={event => set({ protocol: event.target.value as Settings['protocol'] })}>
            <option value="https">HTTPS</option>
            <option value="http">HTTP（本地/测试环境）</option>
          </select>
        </div>
      </div>
      <div className="footer">
        <button className="btn" disabled={probing} onClick={submit}>
          {probing ? '正在探测连接…' : saved ? '已保存 ✓' : '保存设置'}
        </button>
      </div>
    </>
  )
}
