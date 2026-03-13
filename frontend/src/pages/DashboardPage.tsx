import {
  BarChartOutlined,
  CheckCircleOutlined,
  DeleteOutlined,
  ExclamationCircleOutlined,
  FileSearchOutlined,
  FileTextOutlined,
  IdcardOutlined,
  LogoutOutlined,
  MedicineBoxOutlined,
  PlusOutlined,
  TeamOutlined,
  UserOutlined
} from "@ant-design/icons";
import {
  Button,
  Card,
  Checkbox,
  Col,
  DatePicker,
  Form,
  Input,
  InputNumber,
  Layout,
  List,
  Menu,
  Popconfirm,
  Progress,
  Row,
  Select,
  Skeleton,
  Space,
  Statistic,
  Table,
  Tag,
  Typography,
  message
} from "antd";
import type { ColumnsType } from "antd/es/table";
import dayjs from "dayjs";
import { useEffect, useMemo, useState } from "react";
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { z } from "zod";
import {
  createPlan,
  createSleepRecord,
  getAssessments,
  getDashboard,
  getPatients,
  getPlans,
  getProfile,
  getSleepRecords,
  submitAssessment,
  updateProfile,
  updateTaskStatus,
  deleteSleepRecord
} from "../api/services";
import type { DashboardOverview, InterventionPlan, SleepAssessment, SleepRecord, UserProfile } from "../types/models";

const { Header, Content, Footer, Sider } = Layout;
const { Title, Text } = Typography;

const assessmentFormSchema = z.object({
  q1: z.number().int().min(0).max(3),
  q2: z.number().int().min(0).max(3),
  q3: z.number().int().min(0).max(3),
  q4: z.number().int().min(0).max(3),
  q5: z.number().int().min(0).max(3),
  q6: z.number().int().min(0).max(3),
  q7: z.number().int().min(0).max(3)
});

const recordFormSchema = z
  .object({
    sleepStart: z.any(),
    sleepEnd: z.any(),
    qualityScore: z.number().int().min(0).max(100),
    noiseLevel: z.number().int().min(0).max(120).optional(),
    temperature: z.number().min(10).max(45).optional(),
    humidity: z.number().min(0).max(100).optional(),
    lightLevel: z.number().int().min(0).max(1000).optional(),
    caffeineIntake: z.number().int().min(0).max(20).optional(),
    alcoholIntake: z.number().int().min(0).max(20).optional(),
    exerciseMinutes: z.number().int().min(0).max(300).optional()
  })
  .refine((data) => dayjs(data.sleepEnd).isAfter(dayjs(data.sleepStart)), {
    message: "醒来时间必须晚于入睡时间",
    path: ["sleepEnd"]
  });

interface Props {
  initialUser: UserProfile;
  onLogout: () => void;
  onProfileRefresh: (user: UserProfile) => void;
}

function riskLabel(level: string) {
  if (level === "HIGH") return "高风险";
  if (level === "MEDIUM") return "中风险";
  return "低风险";
}

function roleLabel(role: string) {
  if (role === "ADMIN") return "管理员";
  if (role === "DOCTOR") return "医生";
  if (role === "RESEARCHER") return "研究员";
  return "普通用户";
}

function planStatusLabel(status: string) {
  if (status === "ACTIVE") return "进行中";
  if (status === "PAUSED") return "已暂停";
  return "已完成";
}

const overviewKeyLabel: Record<string, string> = {
  assessmentCount: "评估次数",
  recordCount: "睡眠记录数",
  pendingTasks: "待完成任务",
  latestRiskLevel: "最近风险等级",
  avgDurationHours: "平均睡眠时长(小时)",
  avgQualityScore: "平均质量评分",
  patientCount: "患者总数",
  planCount: "干预计划数",
  highRiskCount: "高风险评估数",
  pendingTaskCount: "全局待办任务"
};

export default function DashboardPage({ initialUser, onLogout, onProfileRefresh }: Props) {
  const [messageApi, contextHolder] = message.useMessage();
  const [user, setUser] = useState<UserProfile>(initialUser);
  const [dashboard, setDashboard] = useState<DashboardOverview | null>(null);
  const [assessments, setAssessments] = useState<SleepAssessment[]>([]);
  const [records, setRecords] = useState<SleepRecord[]>([]);
  const [plans, setPlans] = useState<InterventionPlan[]>([]);
  const [patients, setPatients] = useState<Array<{ id: number; name: string; phone?: string; age?: number; gender?: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [activeKey, setActiveKey] = useState("overview");

  const [profileForm] = Form.useForm();
  const [assessmentForm] = Form.useForm();
  const [recordForm] = Form.useForm();
  const [planForm] = Form.useForm();

  const isDoctor = user.role === "DOCTOR" || user.role === "ADMIN";

  const lineData = useMemo(
    () =>
      records
        .slice()
        .reverse()
        .map((item) => ({
          date: dayjs(item.sleepStart).format("MM-DD"),
          duration: item.durationHours,
          quality: item.qualityScore
        })),
    [records]
  );

  const recordColumns: ColumnsType<SleepRecord> = [
    {
      title: "入睡时间",
      dataIndex: "sleepStart",
      render: (value: string) => dayjs(value).format("YYYY-MM-DD HH:mm")
    },
    {
      title: "醒来时间",
      dataIndex: "sleepEnd",
      render: (value: string) => dayjs(value).format("YYYY-MM-DD HH:mm")
    },
    {
      title: "睡眠时长(小时)",
      dataIndex: "durationHours"
    },
    {
      title: "质量评分",
      dataIndex: "qualityScore",
      render: (value: number) => <Progress percent={value} size="small" />
    },
    {
      title: "操作",
      key: "action",
      render: (_, record) => (
        <Popconfirm
          title="确认删除这条睡眠记录吗？"
          description="删除后不可恢复，请谨慎操作。"
          icon={<ExclamationCircleOutlined style={{ color: "#faad14" }} />}
          okText="确认删除"
          cancelText="取消"
          onConfirm={async () => {
            try {
              await deleteSleepRecord(record.id);
              messageApi.success("睡眠记录已删除");
              await loadRecords();
            } catch (error: unknown) {
              const axiosError = error as { response?: { data?: { message?: string } } };
              messageApi.error(axiosError.response?.data?.message ?? "删除失败，请稍后重试");
            }
          }}
        >
          <Button danger icon={<DeleteOutlined />}>
            删除
          </Button>
        </Popconfirm>
      )
    }
  ];

  async function loadOverview() {
    const [profile, dashboardData] = await Promise.all([getProfile(), getDashboard()]);
    setUser(profile);
    setDashboard(dashboardData);
    profileForm.setFieldsValue(profile);
    onProfileRefresh(profile);
  }

  async function loadAssessments() {
    const data = await getAssessments();
    setAssessments(data);
  }

  async function loadRecords() {
    const data = await getSleepRecords();
    setRecords(data);
  }

  async function loadPlans() {
    const data = await getPlans();
    setPlans(data);
  }

  async function loadPatients() {
    if (!isDoctor) return;
    const data = await getPatients();
    setPatients(data);
  }

  async function initialize() {
    setLoading(true);
    try {
      await Promise.all([loadOverview(), loadAssessments(), loadRecords(), loadPlans(), loadPatients()]);
    } catch (error: unknown) {
      const axiosError = error as { response?: { data?: { message?: string } } };
      messageApi.error(axiosError.response?.data?.message ?? "加载数据失败，请稍后重试");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void initialize();
  }, []);

  const handleProfileUpdate = async (values: Partial<UserProfile>) => {
    setSaving(true);
    try {
      const result = await updateProfile(values);
      messageApi.success(result.message || "个人信息更新成功");
      await loadOverview();
    } catch (error: unknown) {
      const axiosError = error as { response?: { data?: { message?: string } } };
      messageApi.error(axiosError.response?.data?.message ?? "保存失败");
    } finally {
      setSaving(false);
    }
  };

  const handleAssessmentSubmit = async (values: Record<string, number>) => {
    const parsed = assessmentFormSchema.safeParse(values);
    if (!parsed.success) {
      messageApi.error(parsed.error.issues[0]?.message ?? "评估数据不合法");
      return;
    }

    setSaving(true);
    try {
      await submitAssessment(parsed.data);
      messageApi.success("评估提交成功");
      assessmentForm.resetFields();
      await Promise.all([loadAssessments(), loadOverview()]);
    } catch (error: unknown) {
      const axiosError = error as { response?: { data?: { message?: string } } };
      messageApi.error(axiosError.response?.data?.message ?? "提交失败");
    } finally {
      setSaving(false);
    }
  };

  const handleRecordSubmit = async (values: Record<string, unknown>) => {
    const parsed = recordFormSchema.safeParse(values);
    if (!parsed.success) {
      messageApi.error(parsed.error.issues[0]?.message ?? "睡眠记录参数不合法");
      return;
    }

    setSaving(true);
    try {
      await createSleepRecord({
        ...parsed.data,
        sleepStart: dayjs(parsed.data.sleepStart).toISOString(),
        sleepEnd: dayjs(parsed.data.sleepEnd).toISOString()
      });
      messageApi.success("睡眠记录已保存");
      recordForm.resetFields();
      await Promise.all([loadRecords(), loadOverview()]);
    } catch (error: unknown) {
      const axiosError = error as { response?: { data?: { message?: string } } };
      messageApi.error(axiosError.response?.data?.message ?? "提交失败");
    } finally {
      setSaving(false);
    }
  };

  const handleTaskComplete = async (taskId: number, completed: boolean) => {
    try {
      await updateTaskStatus(taskId, completed);
      messageApi.success("任务状态已更新");
      await Promise.all([loadPlans(), loadOverview()]);
    } catch (error: unknown) {
      const axiosError = error as { response?: { data?: { message?: string } } };
      messageApi.error(axiosError.response?.data?.message ?? "更新失败");
    }
  };

  const handleCreatePlan = async (values: {
    userId: number;
    title: string;
    description: string;
    startDate: dayjs.Dayjs;
    endDate?: dayjs.Dayjs;
    tasks: Array<{ title: string; taskType: string; dueDate?: dayjs.Dayjs }>;
  }) => {
    setSaving(true);
    try {
      await createPlan({
        userId: values.userId,
        title: values.title,
        description: values.description,
        startDate: values.startDate.toISOString(),
        endDate: values.endDate?.toISOString(),
        tasks: values.tasks.map((task) => ({
          title: task.title,
          taskType: task.taskType,
          dueDate: task.dueDate?.toISOString()
        }))
      });
      messageApi.success("干预计划创建成功");
      planForm.resetFields();
      await Promise.all([loadPlans(), loadPatients()]);
    } catch (error: unknown) {
      const axiosError = error as { response?: { data?: { message?: string } } };
      messageApi.error(axiosError.response?.data?.message ?? "创建失败");
    } finally {
      setSaving(false);
    }
  };

  const renderOverview = () => {
    if (!dashboard) return <Skeleton active paragraph={{ rows: 6 }} />;

    const overview = dashboard.overview;

    return (
      <Space direction="vertical" size={16} style={{ width: "100%" }}>
        <Row gutter={[16, 16]}>
          {Object.entries(overview).map(([key, value]) => (
            <Col key={key} xs={24} sm={12} md={8} lg={6}>
              <Card bordered={false} className="ws-card">
                <Statistic
                  title={overviewKeyLabel[key] ?? key}
                  value={
                    key === "latestRiskLevel" && typeof value === "string"
                      ? riskLabel(value)
                      : (value ?? "-")
                  }
                />
              </Card>
            </Col>
          ))}
        </Row>
        <Card title="近阶段睡眠趋势" bordered={false} className="ws-card">
          {lineData.length === 0 ? (
            <Text type="secondary">暂无睡眠记录，请先填写睡眠日志。</Text>
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={lineData}>
                <XAxis dataKey="date" />
                <YAxis />
                <Tooltip />
                <Line type="monotone" dataKey="duration" stroke="#1677ff" name="睡眠时长" strokeWidth={2} />
                <Line type="monotone" dataKey="quality" stroke="#52c41a" name="质量评分" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </Card>
      </Space>
    );
  };

  const renderProfile = () => (
    <Card title="个人信息" bordered={false} className="ws-card">
      <Form form={profileForm} layout="vertical" onFinish={handleProfileUpdate}>
        <Row gutter={16}>
          <Col xs={24} md={12}>
            <Form.Item label="姓名" name="name" rules={[{ required: true, message: "请输入姓名" }]}>
              <Input />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item label="年龄" name="age">
              <InputNumber style={{ width: "100%" }} min={0} max={120} />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item label="性别" name="gender">
              <Select
                options={[
                  { label: "男", value: "男" },
                  { label: "女", value: "女" },
                  { label: "其他", value: "其他" }
                ]}
              />
            </Form.Item>
          </Col>
          <Col xs={24} md={12}>
            <Form.Item label="角色">
              <Input value={roleLabel(user.role)} disabled />
            </Form.Item>
          </Col>
          <Col xs={24}>
            <Form.Item label="病史" name="medicalHistory">
              <Input.TextArea rows={3} placeholder="请填写病史信息" />
            </Form.Item>
          </Col>
          <Col xs={24}>
            <Form.Item label="过敏史" name="allergyHistory">
              <Input.TextArea rows={3} placeholder="请填写过敏史信息" />
            </Form.Item>
          </Col>
        </Row>
        <Button type="primary" htmlType="submit" loading={saving}>
          保存个人信息
        </Button>
      </Form>
    </Card>
  );

  const renderAssessments = () => (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Card title="睡眠评估（PSQI 简化版）" bordered={false} className="ws-card">
        <Form form={assessmentForm} layout="vertical" onFinish={handleAssessmentSubmit}>
          <Row gutter={16}>
            {[1, 2, 3, 4, 5, 6, 7].map((index) => (
              <Col key={index} xs={24} md={12} lg={8}>
                <Form.Item
                  label={`问题${index}（0-3分）`}
                  name={`q${index}`}
                  rules={[{ required: true, message: "请选择评分" }]}
                >
                  <Select
                    placeholder="请选择"
                    options={[
                      { label: "0分（无）", value: 0 },
                      { label: "1分（轻度）", value: 1 },
                      { label: "2分（中度）", value: 2 },
                      { label: "3分（重度）", value: 3 }
                    ]}
                  />
                </Form.Item>
              </Col>
            ))}
          </Row>
          <Button type="primary" htmlType="submit" loading={saving}>
            提交评估
          </Button>
        </Form>
      </Card>

      <Card title="历史评估结果" bordered={false} className="ws-card">
        <List
          dataSource={assessments}
          locale={{ emptyText: "暂无评估数据" }}
          renderItem={(item) => (
            <List.Item>
              <List.Item.Meta
                title={
                  <Space>
                    <Text strong>总分：{item.totalScore}</Text>
                    <Tag color={item.riskLevel === "HIGH" ? "red" : item.riskLevel === "MEDIUM" ? "orange" : "green"}>
                      {riskLabel(item.riskLevel)}
                    </Tag>
                  </Space>
                }
                description={`评估时间：${dayjs(item.createdAt).format("YYYY-MM-DD HH:mm")} ｜ 建议：${item.suggestion}`}
              />
            </List.Item>
          )}
        />
      </Card>
    </Space>
  );

  const renderRecords = () => (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Card title="新增睡眠记录" bordered={false} className="ws-card">
        <Form form={recordForm} layout="vertical" onFinish={handleRecordSubmit}>
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item label="入睡时间" name="sleepStart" rules={[{ required: true, message: "请选择入睡时间" }]}>
                <DatePicker showTime style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item label="醒来时间" name="sleepEnd" rules={[{ required: true, message: "请选择醒来时间" }]}>
                <DatePicker showTime style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item label="睡眠质量评分" name="qualityScore" rules={[{ required: true, message: "请输入质量评分" }]}>
                <InputNumber min={0} max={100} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item label="噪音(dB)" name="noiseLevel">
                <InputNumber min={0} max={120} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item label="温度(℃)" name="temperature">
                <InputNumber min={10} max={45} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item label="湿度(%)" name="humidity">
                <InputNumber min={0} max={100} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item label="咖啡因摄入(杯)" name="caffeineIntake">
                <InputNumber min={0} max={20} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item label="饮酒量(杯)" name="alcoholIntake">
                <InputNumber min={0} max={20} style={{ width: "100%" }} />
              </Form.Item>
            </Col>
          </Row>
          <Button type="primary" htmlType="submit" loading={saving}>
            保存记录
          </Button>
        </Form>
      </Card>

      <Card title="历史睡眠记录" bordered={false} className="ws-card">
        <Table
          rowKey="id"
          columns={recordColumns}
          dataSource={records}
          pagination={{ pageSize: 6 }}
          scroll={{ x: 820 }}
          locale={{ emptyText: "暂无睡眠记录" }}
        />
      </Card>
    </Space>
  );

  const renderPlans = () => (
    <Card title="干预计划与任务打卡" bordered={false} className="ws-card">
      <List
        dataSource={plans}
        locale={{ emptyText: "暂无干预计划" }}
        renderItem={(plan) => (
          <List.Item>
            <List.Item.Meta
              avatar={<CheckCircleOutlined style={{ fontSize: 20, color: "#1677ff" }} />}
              title={
                <Space>
                  <Text strong>{plan.title}</Text>
                  <Tag color={plan.status === "ACTIVE" ? "blue" : plan.status === "PAUSED" ? "orange" : "green"}>
                    {planStatusLabel(plan.status)}
                  </Tag>
                </Space>
              }
              description={
                <Space direction="vertical" size={6}>
                  <Text>{plan.description}</Text>
                  <Text type="secondary">
                    开始时间：{dayjs(plan.startDate).format("YYYY-MM-DD")} ｜ 制定医生：{plan.createdBy?.name}
                  </Text>
                  <Space direction="vertical" style={{ width: "100%" }}>
                    {plan.tasks.map((task) => (
                      <Card key={task.id} size="small" style={{ borderRadius: 12 }}>
                        <Space size={12} align="start" style={{ width: "100%", justifyContent: "space-between" }}>
                          <div>
                            <Text>{task.title}</Text>
                            <br />
                            <Text type="secondary">类型：{task.taskType}</Text>
                          </div>
                          <Checkbox checked={task.completed} onChange={(event) => void handleTaskComplete(task.id, event.target.checked)}>
                            已完成
                          </Checkbox>
                        </Space>
                      </Card>
                    ))}
                  </Space>
                </Space>
              }
            />
          </List.Item>
        )}
      />
    </Card>
  );

  const renderDoctorWorkbench = () => (
    <Space direction="vertical" size={16} style={{ width: "100%" }}>
      <Card title="患者列表" bordered={false} className="ws-card" extra={<TeamOutlined />}>
        <Table
          rowKey="id"
          dataSource={patients}
          pagination={{ pageSize: 6 }}
          locale={{ emptyText: "暂无患者数据" }}
          columns={[
            { title: "患者ID", dataIndex: "id" },
            { title: "姓名", dataIndex: "name" },
            { title: "手机号", dataIndex: "phone" },
            { title: "年龄", dataIndex: "age" },
            { title: "性别", dataIndex: "gender" }
          ]}
        />
      </Card>

      <Card title="创建干预计划" bordered={false} className="ws-card" extra={<PlusOutlined />}>
        <Form form={planForm} layout="vertical" onFinish={handleCreatePlan}>
          <Row gutter={16}>
            <Col xs={24} md={12}>
              <Form.Item label="患者" name="userId" rules={[{ required: true, message: "请选择患者" }]}>
                <Select
                  placeholder="请选择患者"
                  options={patients.map((item) => ({ label: `${item.name}（${item.phone ?? "无手机号"}）`, value: item.id }))}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item label="计划标题" name="title" rules={[{ required: true, message: "请输入计划标题" }]}>
                <Input />
              </Form.Item>
            </Col>
            <Col xs={24}>
              <Form.Item label="计划描述" name="description" rules={[{ required: true, message: "请输入计划描述" }]}>
                <Input.TextArea rows={3} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item label="开始日期" name="startDate" rules={[{ required: true, message: "请选择开始日期" }]}>
                <DatePicker showTime style={{ width: "100%" }} />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item label="结束日期" name="endDate">
                <DatePicker showTime style={{ width: "100%" }} />
              </Form.Item>
            </Col>
          </Row>

          <Form.List
            name="tasks"
            initialValue={[{ title: "", taskType: "CBTI" }]}
            rules={[{ validator: async (_, value) => (value && value.length > 0 ? Promise.resolve() : Promise.reject(new Error("至少添加一条任务"))) }]}
          >
            {(fields, { add, remove }) => (
              <Space direction="vertical" style={{ width: "100%" }} size={12}>
                {fields.map((field, index) => (
                  <Card key={field.key} size="small" title={`任务 ${index + 1}`}>
                    <Row gutter={16}>
                      <Col xs={24} md={10}>
                        <Form.Item
                          {...field}
                          name={[field.name, "title"]}
                          label="任务标题"
                          rules={[{ required: true, message: "请输入任务标题" }]}
                        >
                          <Input />
                        </Form.Item>
                      </Col>
                      <Col xs={24} md={8}>
                        <Form.Item
                          {...field}
                          name={[field.name, "taskType"]}
                          label="任务类型"
                          rules={[{ required: true, message: "请选择任务类型" }]}
                        >
                          <Select
                            options={[
                              { label: "CBT-I", value: "CBTI" },
                              { label: "冥想", value: "MEDITATION" },
                              { label: "呼吸训练", value: "BREATHING" },
                              { label: "睡眠教育", value: "EDUCATION" },
                              { label: "睡眠日记", value: "DIARY" },
                              { label: "其他", value: "OTHER" }
                            ]}
                          />
                        </Form.Item>
                      </Col>
                      <Col xs={24} md={6}>
                        <Form.Item {...field} name={[field.name, "dueDate"]} label="截止时间">
                          <DatePicker showTime style={{ width: "100%" }} />
                        </Form.Item>
                      </Col>
                    </Row>
                    <Button danger onClick={() => remove(field.name)}>
                      删除任务
                    </Button>
                  </Card>
                ))}

                <Button type="dashed" onClick={() => add({ title: "", taskType: "CBTI" })} block>
                  新增任务
                </Button>
              </Space>
            )}
          </Form.List>

          <Button type="primary" htmlType="submit" loading={saving} style={{ marginTop: 16 }}>
            创建计划
          </Button>
        </Form>
      </Card>
    </Space>
  );

  const renderResearch = () => (
    <Card title="科研与数据共享" bordered={false} className="ws-card" extra={<FileSearchOutlined />}>
      <div style={{ padding: 24, textAlign: "center" }}>
        <Title level={4}>科研数据管理</Title>
        <Text type="secondary" style={{ display: "block", marginBottom: 24 }}>
          管理研究项目、申请数据访问权限、导出匿名化数据
        </Text>
        <Button type="primary" size="large" onClick={() => window.open("/research", "_blank")}>
          进入科研管理平台
        </Button>
      </div>
    </Card>
  );

  const menuItems = [
    { key: "overview", label: "数据概览", icon: <BarChartOutlined /> },
    { key: "profile", label: "个人信息", icon: <IdcardOutlined /> },
    { key: "assessment", label: "睡眠评估", icon: <FileSearchOutlined /> },
    { key: "record", label: "睡眠记录", icon: <FileTextOutlined /> },
    { key: "plan", label: "干预任务", icon: <MedicineBoxOutlined /> },
    ...(isDoctor ? [{ key: "doctor", label: "医生工作台", icon: <TeamOutlined /> }] : []),
    ...(user.role === "RESEARCHER" || user.role === "ADMIN" ? [{ key: "research", label: "科研管理", icon: <FileSearchOutlined /> }] : [])
  ];

  const renderActivePanel = () => {
    switch (activeKey) {
      case "profile":
        return renderProfile();
      case "assessment":
        return renderAssessments();
      case "record":
        return renderRecords();
      case "plan":
        return renderPlans();
      case "doctor":
        return renderDoctorWorkbench();
      case "research":
        return renderResearch();
      case "overview":
      default:
        return renderOverview();
    }
  };

  return (
    <Layout className="app-layout">
      {contextHolder}
      <header>
        <Header className="app-header">
          <div>
            <Title level={4} style={{ margin: 0, color: "#ffffff" }}>
              WorldSleep 世界睡眠整合疗法 WST-I 体系系统
            </Title>
            <Text style={{ color: "#d7e3ff" }}>欢迎你，{user.name}</Text>
          </div>
          <Space>
            <Tag color="blue" icon={<UserOutlined />}>
              {roleLabel(user.role)}
            </Tag>
            <Button icon={<LogoutOutlined />} onClick={onLogout}>
              退出登录
            </Button>
          </Space>
        </Header>
      </header>

      <main>
        <Layout className="app-body">
          <Sider className="app-sider" width={240} breakpoint="lg" collapsedWidth={0}>
            <Menu
              mode="inline"
              selectedKeys={[activeKey]}
              onClick={({ key }) => setActiveKey(key)}
              items={menuItems}
              style={{ height: "100%", borderInlineEnd: "none" }}
            />
          </Sider>
          <Content className="app-content">
            {loading ? (
              <Card className="ws-card" bordered={false}>
                <Skeleton active paragraph={{ rows: 12 }} />
              </Card>
            ) : (
              renderActivePanel()
            )}
          </Content>
        </Layout>
      </main>

      <footer>
        <Footer className="app-footer">WorldSleep WST-I 系统 · 睡眠医学与数字干预融合平台</Footer>
      </footer>
    </Layout>
  );
}
