import { Alert, Button, Result } from "antd";
import { Component, type ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = {
    hasError: false,
    message: ""
  };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message };
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <Result
          status="error"
          title="页面出现异常"
          subTitle="系统已捕获错误，请刷新页面重试。"
          extra={
            <>
              <Alert message={this.state.message || "未知错误"} type="error" showIcon style={{ marginBottom: 16 }} />
              <Button type="primary" onClick={this.handleReload}>
                刷新页面
              </Button>
            </>
          }
        />
      );
    }

    return this.props.children;
  }
}
