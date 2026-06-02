# QDII-ETF 动态溢价率监控系统

基于设计文档实现的 Python MVP，支持配置化 ETF 映射、动态溢价率计算、CSV 历史记录、日志和 Webhook 告警框架。

## 快速运行

```powershell
python main.py --once --mock
```

如果本机的 `python` 指向 Windows Store 占位程序，可使用实际解释器路径运行：

```powershell
C:\Users\YZ-X-096\AppData\Local\Python\bin\python.exe main.py --once --mock
```

运行后会生成：

- `logs/app.log`
- `data_history/premium_YYYY-MM.csv`

## 网页仪表盘

```powershell
python main.py --web --mock
```

然后打开：

```text
http://127.0.0.1:8000
```

## 配置

主要配置在 `config.yaml`：

- `data_source`: `mock` 或 `live`
- `refresh_interval`: 刷新间隔，默认 30 秒
- `etfs`: ETF、Wind 代码、美股映射和预警阈值
- `alert`: Webhook 告警开关、地址和防抖时间
- `ibkr`: IB Gateway / TWS 连接参数

## 实盘模式

实盘运行前需要安装并配置：

```powershell
pip install -r requirements.txt
```

并确保：

- WindPy 可用且 Wind 终端授权正常
- IB Gateway / TWS 已启动并允许 API 连接
- `config.yaml` 中 `data_source: live`

然后运行：

```powershell
python main.py
```

## 计算公式

```text
us_change = (us_now - us_prev_close) / us_prev_close
estimated_nav = nav * (1 + us_change)
premium_rate = (etf_price - estimated_nav) / estimated_nav
```
