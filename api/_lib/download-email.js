/**
 * Japanese email templates for download requests.
 * Content is limited to facts about the request itself: no claims, figures
 * or promises beyond what the visitor asked for.
 */
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function visitorEmail({ lead, files, replyTo }) {
  const subject = `【PROTECH】資料送付のご案内：${files[0].title}`;
  const greetingLines = [lead.company, `${lead.name} 様`].filter(Boolean);
  const fileLines = files.map((f) => `・${f.title}（PDF・全${f.pages}ページ）`);
  const noReply = replyTo ? [] : ['※本メールは送信専用のアドレスからお送りしています。ご返信いただいてもお答えできませんので、ご連絡はお問い合わせフォームをご利用ください。'];
  const lines = [
    ...greetingLines,
    '',
    'このたびはPROTECH株式会社の資料をご請求いただき、誠にありがとうございます。',
    'ご請求いただいた資料をPDFファイルで添付いたしましたので、ご確認ください。',
    '',
    '■ 添付資料',
    ...fileLines,
    '',
    '資料の内容に関するご質問や、施策のご相談は、下記のお問い合わせフォームよりお気軽にご連絡ください。',
    'https://pro-tech.jp/contact',
    '',
    '※本メールは、https://pro-tech.jp/download のフォームから資料をご請求いただいた方へ自動でお送りしています。お心当たりがない場合は、お手数ですが本メールを破棄してください。',
    ...noReply,
    '',
    '────────────────',
    'PROTECH株式会社',
    'https://pro-tech.jp',
    '────────────────'
  ];
  const text = lines.join('\n');
  const html = '<div style="font-family:\'Hiragino Sans\',\'Noto Sans JP\',Meiryo,sans-serif;font-size:14px;line-height:1.8;color:#1e293b">' +
    lines.map((l) => {
      if (!l) return '<br>';
      const safe = esc(l).replace(/(https:\/\/pro-tech\.jp\/[a-z]*)/g, '<a href="$1">$1</a>');
      return `<div>${safe}</div>`;
    }).join('') + '</div>';
  return { subject, text, html };
}

function ownerEmail({ lead, files, mailResult }) {
  const subject = `【資料DL】${files[0].title}｜${lead.company || '会社名なし'} ${lead.name} 様`;
  const lines = [
    'pro-tech.jp/download から資料請求がありました。',
    '',
    `受付ID: ${lead.id}`,
    `受付日時: ${lead.created_at_jst}（JST）`,
    `資料: ${files.map((f) => f.title).join(' / ')}`,
    `お名前: ${lead.name}`,
    `会社名: ${lead.company || '（未入力）'}`,
    `メールアドレス: ${lead.email}`,
    `プライバシーポリシー同意: あり（${lead.consent_version}）`,
    `資料メール送信: ${mailResult.ok ? '受付済み（' + mailResult.provider + '）' : '失敗（要フォロー）'}`,
    '',
    '記録先: Google スプレッドシートの「Downloads」タブ'
  ];
  const text = lines.join('\n');
  return { subject, text, html: '<pre style="font-family:inherit;white-space:pre-wrap">' + esc(text) + '</pre>' };
}

module.exports = { visitorEmail, ownerEmail };
