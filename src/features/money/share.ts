/** Click a temporary download link. The blob URL is revoked late: Safari and Firefox start the download after the click returns. */
export function downloadBlob(blob: Blob, filename: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Browser download of a CSV (BOM so spreadsheets read UTF-8). */
export function shareCsv(filename: string, text: string) {
  downloadBlob(new Blob(['\uFEFF', text], { type: 'text/csv;charset=utf-8' }), filename);
}
