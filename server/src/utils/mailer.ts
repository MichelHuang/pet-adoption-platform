import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host: 'smtp.qq.com',
  port: 465,
  secure: true,
  auth: {
    user: process.env['SMTP_USER'],
    pass: process.env['SMTP_PASS'],
  },
});

export async function sendVerifyCode(to: string, code: string) {
  await transporter.sendMail({
    from: process.env['SMTP_FROM'] ?? process.env['SMTP_USER'],
    to,
    subject: '【宠物领养平台】您的验证码',
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:0 auto;padding:32px;background:#fcfbf8;border-radius:16px;">
        <h2 style="color:#1e293b;margin-bottom:8px;">验证码</h2>
        <p style="color:#64748b;font-size:14px;">您正在进行账号操作，验证码为：</p>
        <div style="font-size:36px;font-weight:bold;letter-spacing:8px;color:#fbbe30;margin:24px 0;">${code}</div>
        <p style="color:#94a3b8;font-size:12px;">验证码 10 分钟内有效，请勿泄露给他人。</p>
      </div>
    `,
  });
}
