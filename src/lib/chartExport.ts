export async function captureChartAsPngDataUrl(
  container: HTMLElement | null,
  headerTitle?: string,
  headerSubtitle?: string
): Promise<{ dataUrl: string; aspectRatio: number } | null> {
  if (!container) return null;

  // Prioritaskan SVG grafik utama (Recharts atau SVG Boxplot/Heatmap)
  const svgs = Array.from(container.querySelectorAll('svg'));
  const chartSvg =
    svgs.find((s) => s.classList.contains('recharts-surface')) ??
    svgs.find((s) => s.getBoundingClientRect().width > 120) ??
    svgs[0];

  if (!chartSvg) return null;

  const rect = chartSvg.getBoundingClientRect();
  const width = Math.max(640, Math.round(rect.width));
  const height = Math.max(320, Math.round(rect.height));

  const cloned = chartSvg.cloneNode(true) as SVGElement;
  cloned.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  cloned.setAttribute('width', String(width));
  cloned.setAttribute('height', String(height));

  const serializer = new XMLSerializer();
  const svgString = serializer.serializeToString(cloned);
  const svgBlob = new Blob([svgString], {
    type: 'image/svg+xml;charset=utf-8',
  });
  const url = URL.createObjectURL(svgBlob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = (err) => reject(err);
      image.src = url;
    });

    const padding = 28;
    const headerH = headerTitle ? 64 : 16;
    const scale = 2;
    const canvas = document.createElement('canvas');
    canvas.width = (width + padding * 2) * scale;
    canvas.height = (height + padding * 2 + headerH) * scale;

    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.scale(scale, scale);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width + padding * 2, height + padding * 2 + headerH);

    if (headerTitle) {
      ctx.fillStyle = '#0057B8';
      ctx.font = 'bold 15px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(headerTitle, padding, 28);

      if (headerSubtitle) {
        ctx.fillStyle = '#64748B';
        ctx.font = '12px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(headerSubtitle, padding, 46);
      }

      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padding, 56);
      ctx.lineTo(width + padding, 56);
      ctx.stroke();
    }

    ctx.drawImage(img, padding, headerH + 8, width, height);

    return {
      dataUrl: canvas.toDataURL('image/png'),
      aspectRatio: (height + padding * 2 + headerH) / (width + padding * 2),
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function triggerPngDownload(dataUrl: string, filename: string) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename.endsWith('.png') ? filename : `${filename}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
