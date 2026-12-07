/**
 * Catalog of gated download resources.
 * Files are NOT stored in the public repo or under frontend/. In production they
 * are read from a private Vercel Blob store at `blobPath`; locally, from
 * DOWNLOAD_FILES_DIR (tests only). Page counts are the counts of the PDFs
 * converted on 2026-12-07 from the 2026-12-03 decks.
 */
const RESOURCES = {
  dianping: {
    title: '大衆点評インバウンド集客読本',
    pages: 28,
    blobPath: 'downloads/01_dianping_inbound_dokuhon.pdf',
    filename: 'PROTECH_大衆点評インバウンド集客読本.pdf'
  },
  red: {
    title: '小紅書マーケティング完全攻略マニュアル',
    pages: 35,
    blobPath: 'downloads/02_xiaohongshu_marketing_manual.pdf',
    filename: 'PROTECH_小紅書マーケティング完全攻略マニュアル.pdf'
  },
  inbound: {
    title: '最新インバウンドトレンド白書2026',
    pages: 52,
    blobPath: 'downloads/03_inbound_trend_whitepaper_2026.pdf',
    filename: 'PROTECH_インバウンドトレンド白書2026.pdf'
  },
  company: {
    title: 'PROTECH株式会社 会社紹介資料',
    pages: 19,
    blobPath: 'downloads/04_protech_company_profile.pdf',
    filename: 'PROTECH_会社紹介資料.pdf'
  }
};

function getResource(key) {
  return Object.prototype.hasOwnProperty.call(RESOURCES, key) ? RESOURCES[key] : null;
}

module.exports = { RESOURCES, getResource };
