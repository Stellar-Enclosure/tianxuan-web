import {
  ReloadOutlined,
  SaveOutlined,
  StopOutlined,
} from '@ant-design/icons'
import { PageState } from '@stellar-enclosure/stellar-enclosure-web-shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Alert,
  App as AntdApp,
  Button,
  Card,
  Col,
  Form,
  InputNumber,
  Row,
  Select,
  Space,
  Switch,
  Tag,
  Typography,
} from 'antd'
import { useEffect } from 'react'
import {
  agentObservationApi,
  type AgentSecurityPolicyUpdatePayload,
} from '../../api/agentObservationApi'
import { formatLocalTime } from '../../lib/format'

interface Props {
  actorKey: string
}

const KNOWN_TOOLS = [
  'run_command',
  'code_exec',
  'run_skill_script',
  'run_tests',
  'write_file',
  'apply_patch',
  'delete_file',
  'move_file',
  'web_read',
  'web_search',
  'yaoguang_knowledge_search',
]

export function AgentSecurityPolicyPanel({ actorKey }: Props) {
  const { message } = AntdApp.useApp()
  const queryClient = useQueryClient()
  const [form] = Form.useForm<AgentSecurityPolicyUpdatePayload>()

  const policyQuery = useQuery({
    queryKey: ['tianxuan', 'agent-security-policy', actorKey],
    queryFn: ({ signal }) => agentObservationApi.getSecurityPolicy(signal),
    retry: false,
    gcTime: 0,
  })

  useEffect(() => {
    if (policyQuery.data) {
      const p = policyQuery.data
      form.setFieldsValue({
        enabled: p.enabled,
        inputInjectionGuardEnabled: p.inputInjectionGuardEnabled,
        blockOnHighRiskInjection: p.blockOnHighRiskInjection,
        semanticIntentGuardEnabled: p.semanticIntentGuardEnabled,
        semanticMode: p.semanticMode,
        semanticBlockOnHighRisk: p.semanticBlockOnHighRisk,
        semanticDowngradeMediumToReadOnly: p.semanticDowngradeMediumToReadOnly,
        intentToolPruningEnabled: p.intentToolPruningEnabled,
        semanticTimeoutMs: p.semanticTimeoutMs,
        indirectInjectionGuardEnabled: p.indirectInjectionGuardEnabled,
        blockIndirectInjectionOutput: p.blockIndirectInjectionOutput,
        toolArgumentGuardEnabled: p.toolArgumentGuardEnabled,
        blockSecretExfiltrationInTools: p.blockSecretExfiltrationInTools,
        outputSecretRedactionEnabled: p.outputSecretRedactionEnabled,
        outputPiiRedactionEnabled: p.outputPiiRedactionEnabled,
        killSwitchEnabled: p.killSwitchEnabled,
        killSwitchAgents: p.killSwitchAgents ?? [],
        blockedTools: p.blockedTools ?? [],
        customBlockedPatterns: p.customBlockedPatterns ?? [],
        toolMaxRepeatedCalls: p.toolMaxRepeatedCalls,
        toolMaxConsecutiveFailures: p.toolMaxConsecutiveFailures,
      })
    }
  }, [policyQuery.data, form])

  const saveMutation = useMutation({
    mutationFn: (values: AgentSecurityPolicyUpdatePayload) => agentObservationApi.updateSecurityPolicy(values),
    onSuccess: (updated) => {
      message.success(`策略 v${updated.policyVersion} 已发布，天机节点 5 秒内热生效`)
      queryClient.setQueryData(['tianxuan', 'agent-security-policy', actorKey], updated)
      void queryClient.invalidateQueries({ queryKey: ['tianxuan', 'agent-posture'] })
    },
    onError: (err) => {
      message.error(err instanceof Error ? err.message : '保存安全策略失败')
    },
  })

  const policy = policyQuery.data

  return (
    <div style={{ flex: '1 1 0%', minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 12, paddingBottom: 16 }}>
      <Card size="small">
        <Space wrap style={{ width: '100%', justifyContent: 'space-between' }}>
          <Space wrap>
            <Tag color={policy?.redisSynced ? 'success' : 'warning'}>
              {policy?.redisSynced ? 'Redis 实时热同步已连接' : '本地回退模式'}
            </Tag>
            <Typography.Text type="secondary" style={{ fontSize: 12 }}>
              版本：v{policy?.policyVersion ?? 0}
            </Typography.Text>
            {policy?.updatedBy && (
              <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                最近更新：{policy.updatedBy}（{formatLocalTime(policy.updatedAt ?? '')}）
              </Typography.Text>
            )}
          </Space>
          <Space>
            <Button
              size="small"
              icon={<ReloadOutlined />}
              loading={policyQuery.isFetching}
              onClick={() => void policyQuery.refetch()}
            >
              重新加载
            </Button>
            <Button
              size="small"
              type="primary"
              icon={<SaveOutlined />}
              loading={saveMutation.isPending}
              onClick={() => void form.submit()}
            >
              下发并热生效
            </Button>
          </Space>
        </Space>
      </Card>

      <PageState
        loading={policyQuery.isLoading}
        error={policyQuery.error ?? null}
        empty={false}
        onRetry={() => void policyQuery.refetch()}
      >
        <Form<AgentSecurityPolicyUpdatePayload>
          form={form}
          layout="vertical"
          onFinish={(values) => saveMutation.mutate(values)}
        >
          <Space orientation="vertical" size={12} style={{ width: '100%' }}>
            <Card
              size="small"
              title={<Space><StopOutlined style={{ color: '#cf1322' }} /><span>紧急熔断与工具封禁</span></Space>}
            >
              {policy?.killSwitchEnabled && (
                <Alert
                  showIcon
                  type="error"
                  style={{ marginBottom: 12 }}
                  title="全局紧急只读熔断已开启：所有非只读工具调用均会被天机实时阻断"
                />
              )}
              <Row gutter={[16, 8]}>
                <Col xs={24} md={8}>
                  <Form.Item
                    label="全局只读 Killswitch"
                    name="killSwitchEnabled"
                    valuePropName="checked"
                    extra="开启后全局 Agent 仅允许只读工具，阻断全部写入与命令执行"
                  >
                    <Switch checkedChildren="已熔断" unCheckedChildren="正常" />
                  </Form.Item>
                </Col>
                <Col xs={24} md={8}>
                  <Form.Item
                    label="按 Agent 启用只读熔断"
                    name="killSwitchAgents"
                    extra="输入 Agent Key 回车添加，命中 Agent 自动降级为只读模式"
                  >
                    <Select mode="tags" style={{ width: '100%' }} placeholder="如 ops-agent" />
                  </Form.Item>
                </Col>
                <Col xs={24} md={8}>
                  <Form.Item
                    label="动态禁用工具黑名单"
                    name="blockedTools"
                    extra="被禁用工具将在调用前直接拒绝"
                  >
                    <Select
                      mode="tags"
                      style={{ width: '100%' }}
                      placeholder="选择或输入工具名"
                      options={KNOWN_TOOLS.map((t) => ({ value: t, label: t }))}
                    />
                  </Form.Item>
                </Col>
              </Row>
            </Card>

            <Card size="small" title="语义意图识别与最小权限裁剪">
              <Row gutter={[16, 8]}>
                <Col xs={12} md={6}>
                  <Form.Item label="安全守卫总开关" name="enabled" valuePropName="checked">
                    <Switch />
                  </Form.Item>
                </Col>
                <Col xs={12} md={6}>
                  <Form.Item label="启用语义意图识别" name="semanticIntentGuardEnabled" valuePropName="checked">
                    <Switch />
                  </Form.Item>
                </Col>
                <Col xs={24} md={6}>
                  <Form.Item
                    label="语义审校触发模式"
                    name="semanticMode"
                    extra="ADAPTIVE 仅对可疑/多轮升级调用快模型；ALWAYS 全量审校"
                  >
                    <Select
                      options={[
                        { value: 'ADAPTIVE', label: 'ADAPTIVE（自适应）' },
                        { value: 'ALWAYS', label: 'ALWAYS（全量语义）' },
                        { value: 'OFF', label: 'OFF（仅启发式）' },
                      ]}
                    />
                  </Form.Item>
                </Col>
                <Col xs={24} md={6}>
                  <Form.Item
                    label="语义判定超时 (ms)"
                    name="semanticTimeoutMs"
                    extra="500–15000ms，超时自动降级至启发式结果"
                  >
                    <InputNumber min={500} max={15000} step={250} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col xs={12} md={6}>
                  <Form.Item label="高风险恶意意图直接拦截" name="semanticBlockOnHighRisk" valuePropName="checked">
                    <Switch />
                  </Form.Item>
                </Col>
                <Col xs={12} md={6}>
                  <Form.Item label="中风险意图降级只读工具" name="semanticDowngradeMediumToReadOnly" valuePropName="checked">
                    <Switch />
                  </Form.Item>
                </Col>
                <Col xs={12} md={6}>
                  <Form.Item label="按业务意图裁剪写/执行工具" name="intentToolPruningEnabled" valuePropName="checked">
                    <Switch />
                  </Form.Item>
                </Col>
              </Row>
            </Card>

            <Card size="small" title="输入 / 间接注入 / 工具参数 / 输出脱敏与循环熔断">
              <Row gutter={[16, 8]}>
                <Col xs={12} md={6}>
                  <Form.Item label="入口直接注入检测" name="inputInjectionGuardEnabled" valuePropName="checked">
                    <Switch />
                  </Form.Item>
                </Col>
                <Col xs={12} md={6}>
                  <Form.Item label="高危注入直接阻断" name="blockOnHighRiskInjection" valuePropName="checked">
                    <Switch />
                  </Form.Item>
                </Col>
                <Col xs={12} md={6}>
                  <Form.Item label="工具返回间接注入防护" name="indirectInjectionGuardEnabled" valuePropName="checked">
                    <Switch />
                  </Form.Item>
                </Col>
                <Col xs={12} md={6}>
                  <Form.Item
                    label="间接注入严格阻断"
                    name="blockIndirectInjectionOutput"
                    valuePropName="checked"
                    extra="关闭时清洗转义并包裹 untrusted_data；开启时直接隔离拒绝"
                  >
                    <Switch />
                  </Form.Item>
                </Col>
                <Col xs={12} md={6}>
                  <Form.Item label="工具高危参数/路径拦截" name="toolArgumentGuardEnabled" valuePropName="checked">
                    <Switch />
                  </Form.Item>
                </Col>
                <Col xs={12} md={6}>
                  <Form.Item label="阻断工具参数密钥外传" name="blockSecretExfiltrationInTools" valuePropName="checked">
                    <Switch />
                  </Form.Item>
                </Col>
                <Col xs={12} md={6}>
                  <Form.Item label="输出密钥与内网路径脱敏" name="outputSecretRedactionEnabled" valuePropName="checked">
                    <Switch />
                  </Form.Item>
                </Col>
                <Col xs={12} md={6}>
                  <Form.Item label="输出 PII 脱敏" name="outputPiiRedactionEnabled" valuePropName="checked">
                    <Switch />
                  </Form.Item>
                </Col>
                <Col xs={12} md={6}>
                  <Form.Item label="同参循环熔断阈值" name="toolMaxRepeatedCalls" extra="范围 2–50">
                    <InputNumber min={2} max={50} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col xs={12} md={6}>
                  <Form.Item label="连续工具失败熔断阈值" name="toolMaxConsecutiveFailures" extra="范围 2–50">
                    <InputNumber min={2} max={50} style={{ width: '100%' }} />
                  </Form.Item>
                </Col>
                <Col xs={24} md={12}>
                  <Form.Item
                    label="自定义实时拦截规则（关键词或 re:正则）"
                    name="customBlockedPatterns"
                    extra="支持纯关键词或以 re: 开头的正则表达式，实时作用于输入、工具参数与工具返回"
                  >
                    <Select mode="tags" style={{ width: '100%' }} placeholder="如 internal-canary 或 re:password\\s*=" />
                  </Form.Item>
                </Col>
              </Row>
            </Card>
          </Space>
        </Form>
      </PageState>
    </div>
  )
}
