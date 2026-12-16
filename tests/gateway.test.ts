import test from 'node:test'
import assert from 'node:assert/strict'
import { ApiError, NetworkError, authHeaders, classifyProbeFailure, unwrapGatewayResponse } from '../apps/desktop/src/main/gateway'
import type { Settings } from '@golive/core'

const settings: Settings = {
  apiUrl: 'https://gw.example.com',
  adminToken: '',
  databaseUrl: '',
  region: 'oss-cn-test',
  bucket: 'bucket',
  accessKeyId: 'ak',
  accessKeySecret: 'sk',
  publicBaseUrl: 'https://static.example.com',
  domainSuffix: 'lightfish.top',
  protocol: 'https'
}

test('成功响应解包 { success, data } 信封', () => {
  const { status, json } = unwrapGatewayResponse(
    { success: true, data: { id: 'my-app', currentVersion: 4, ossIndexUrl: 'https://x/index.html' } },
    200
  )
  assert.equal(status, 200)
  assert.deepEqual(json, { id: 'my-app', currentVersion: 4, ossIndexUrl: 'https://x/index.html' })
})

test('业务错误为 HTTP 200 + success:false，状态码取信封 code、消息透传', () => {
  assert.throws(
    () => unwrapGatewayResponse({ success: false, code: 404, message: '未找到 app: my-app' }, 200),
    (error: unknown) => error instanceof ApiError && error.status === 404 && error.message === '未找到 app: my-app'
  )
})

test('非 2xx 且无信封时回退 HTTP 状态码', () => {
  assert.throws(
    () => unwrapGatewayResponse('Internal Server Error', 500),
    (error: unknown) => error instanceof ApiError && error.status === 500 && error.message.includes('网关返回 500')
  )
})

test('无信封的裸数据原样返回', () => {
  const raw = { id: 'my-app', currentVersion: 1, ossIndexUrl: 'https://x/index.html' }
  const { json } = unwrapGatewayResponse(raw, 200)
  assert.deepEqual(json, raw)
})

test('authHeaders：未配置令牌时不携带 Authorization', () => {
  assert.deepEqual(authHeaders({ ...settings, adminToken: '' }), { 'Content-Type': 'application/json' })
})

test('authHeaders：配置令牌后携带 Bearer（含空白裁剪）', () => {
  const headers = authHeaders({ ...settings, adminToken: '  tok-123  ' })
  assert.equal(headers.Authorization, 'Bearer tok-123')
  assert.equal(headers['Content-Type'], 'application/json')
})

test('探测失败分类：401 → 令牌问题', () => {
  const result = classifyProbeFailure(new ApiError('无效的管理令牌', 401))
  assert.equal(result.ok, false)
  assert.ok(result.ok === false && result.kind === 'token')
})

test('探测失败分类：404「未找到 app」→ 视为连接正常（占位应用不存在是预期）', () => {
  const result = classifyProbeFailure(new ApiError('未找到 app: golive-probe', 404))
  assert.ok(result.ok === true)
})

test('探测失败分类：404「Not found」→ 指错主机（管理接口不在 api.* 数据网关）', () => {
  const result = classifyProbeFailure(new ApiError('Not found', 404))
  assert.ok(result.ok === false && result.kind === 'host')
  if (result.ok === false) assert.ok(result.message.includes('前端网关'))
})

test('探测失败分类：网络错误 → network', () => {
  const result = classifyProbeFailure(new NetworkError('无法连接网关：timeout'))
  assert.ok(result.ok === false && result.kind === 'network')
})
