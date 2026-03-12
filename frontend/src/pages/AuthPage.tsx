import { LockOutlined, MobileOutlined, UserOutlined } from "@ant-design/icons";
import { Button, Card, Form, Input, Tabs, Typography, message } from "antd";
import { z } from "zod";
import { login, register } from "../api/services";
import type { UserProfile } from "../types/models";

const { Title, Paragraph } = Typography;

const loginSchema = z.object({
  account: z.string().min(1, "请输入手机号或邮箱"),
  password: z.string().min(6, "密码至少 6 位")
});

const registerSchema = z.object({
  name: z.string().min(2, "姓名至少 2 个字符"),
  phone: z.string().min(11, "请输入有效手机号"),
  email: z.string().email("邮箱格式不正确").optional().or(z.literal("")),
  password: z.string().min(6, "密码至少 6 位")
});

interface Props {
  onAuthSuccess: (token: string, user: UserProfile) => void;
}

export default function AuthPage({ onAuthSuccess }: Props) {
  const [messageApi, contextHolder] = message.useMessage();

  const handleLogin = async (values: { account: string; password: string }) => {
    const parsed = loginSchema.safeParse(values);
    if (!parsed.success) {
      messageApi.error(parsed.error.issues[0]?.message ?? "登录信息有误");
      return;
    }

    try {
      const result = await login(parsed.data);
      messageApi.success("登录成功");
      onAuthSuccess(result.token, result.user);
    } catch (error: unknown) {
      const axiosError = error as { response?: { data?: { message?: string } } };
      messageApi.error(axiosError.response?.data?.message ?? "登录失败，请检查账号或密码");
    }
  };

  const handleRegister = async (values: { name: string; phone: string; email?: string; password: string }) => {
    const parsed = registerSchema.safeParse(values);
    if (!parsed.success) {
      messageApi.error(parsed.error.issues[0]?.message ?? "注册信息有误");
      return;
    }

    const payload = {
      ...parsed.data,
      email: parsed.data.email || undefined
    };

    try {
      const result = await register(payload);
      messageApi.success("注册成功，已自动登录");
      onAuthSuccess(result.token, result.user);
    } catch (error: unknown) {
      const axiosError = error as { response?: { data?: { message?: string } } };
      messageApi.error(axiosError.response?.data?.message ?? "注册失败，请稍后重试");
    }
  };

  return (
    <div className="auth-page">
      {contextHolder}
      <Card className="auth-card" bordered={false}>
        <Title level={2} style={{ marginBottom: 8 }}>
          WorldSleep 世界睡眠整合疗法 WST-I 体系系统
        </Title>
        <Paragraph type="secondary">整合睡眠医学、心理干预和生活方式管理，打造个性化睡眠改善方案。</Paragraph>

        <Tabs
          items={[
            {
              key: "login",
              label: "登录",
              children: (
                <Form layout="vertical" onFinish={handleLogin}>
                  <Form.Item label="账号" name="account" rules={[{ required: true, message: "请输入手机号或邮箱" }]}>
                    <Input prefix={<MobileOutlined />} placeholder="手机号或邮箱" />
                  </Form.Item>
                  <Form.Item label="密码" name="password" rules={[{ required: true, message: "请输入密码" }]}>
                    <Input.Password prefix={<LockOutlined />} placeholder="请输入密码" />
                  </Form.Item>
                  <Button type="primary" htmlType="submit" block>
                    立即登录
                  </Button>
                </Form>
              )
            },
            {
              key: "register",
              label: "注册",
              children: (
                <Form layout="vertical" onFinish={handleRegister}>
                  <Form.Item label="姓名" name="name" rules={[{ required: true, message: "请输入姓名" }]}>
                    <Input prefix={<UserOutlined />} placeholder="请输入姓名" />
                  </Form.Item>
                  <Form.Item label="手机号" name="phone" rules={[{ required: true, message: "请输入手机号" }]}>
                    <Input prefix={<MobileOutlined />} placeholder="11位手机号" />
                  </Form.Item>
                  <Form.Item label="邮箱" name="email">
                    <Input placeholder="可选" />
                  </Form.Item>
                  <Form.Item label="密码" name="password" rules={[{ required: true, message: "请输入密码" }]}>
                    <Input.Password prefix={<LockOutlined />} placeholder="至少 6 位" />
                  </Form.Item>
                  <Button type="primary" htmlType="submit" block>
                    提交注册
                  </Button>
                </Form>
              )
            }
          ]}
        />
      </Card>
    </div>
  );
}
