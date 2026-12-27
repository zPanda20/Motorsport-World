import { carToTemplate, type LiveryLayout } from 'race-manager-3d-engine/render';

type Band = [left: number, right: number, accent?: boolean];
type Paint = {
  base: string; contrast: string; trim: string;
  bands: Band[];
  side: 'sweep' | 'summits' | 'sash' | 'fins';
};

// Lateral ranges in metres. Positive X is driver's left on all three panels.
// A team keeps its design across seats, model changes and driver changes.
export const customerPaint: Record<string, Paint> = {
  woodvale: { base: '#176349', contrast: '#f4dc7c', trim: '#f9f9ef', side: 'sweep',
    bands: [[-.18, .18], [-.25, -.22, true], [.22, .25, true]] },
  regen: { base: '#c8e4ef', contrast: '#27243c', trim: '#ff5348', side: 'sash',
    bands: [[-.46, -.16], [-.12, -.05, true]] },
  firth: { base: '#762da1', contrast: '#ffdb45', trim: '#342059', side: 'fins',
    bands: [[-.68, -.45], [.45, .68], [-.40, -.32, true], [.32, .40, true]] },
  rondine: { base: '#b81739', contrast: '#f6f2d9', trim: '#175548', side: 'sash',
    bands: [[-.15, -.03], [.03, .15, true]] },
  summit: { base: '#00bacc', contrast: '#11243e', trim: '#eaff55', side: 'summits',
    bands: [[-.32, .32], [-.04, .04, true]] },
  sirena: { base: '#263aae', contrast: '#fb742a', trim: '#f9ece2', side: 'sweep',
    bands: [[.16, .46], [.49, .53, true], [.08, .12, true]] },
  aurora: { base: '#ffce1b', contrast: '#151a22', trim: '#ff5324', side: 'fins',
    bands: [[-.53, -.23], [.23, .53], [-.23, -.16, true], [.16, .23, true]] },
  garrigue: { base: '#f6efdc', contrast: '#1e64d7', trim: '#f45644', side: 'sash',
    bands: [[.04, .35], [-.09, .01, true], [.39, .43]] },
  silbury: { base: '#274949', contrast: '#baff33', trim: '#a0d5cb', side: 'sweep',
    bands: [[-.10, .10], [-.62, -.56, true], [.56, .62, true]] },
  westport: { base: '#fb751e', contrast: '#172435', trim: '#90e8ff', side: 'fins',
    bands: [[-.17, .37], [.37, .45, true]] },
  gipfel: { base: '#ac1c75', contrast: '#f2f4ff', trim: '#251b4e', side: 'summits',
    bands: [[-.34, .34, true], [-.27, -.05], [.05, .27]] },
  harbour: { base: '#151724', contrast: '#2effcf', trim: '#717fff', side: 'summits',
    bands: [[-.56, -.39], [-.33, -.25, true], [.25, .33, true], [.39, .56]] },
};

type Point = [z: number, height: number];

export function drawCustomerPaint(ctx: CanvasRenderingContext2D, layout: LiveryLayout, team: string) {
  if (!Object.hasOwn(customerPaint, team)) throw Error('Unknown customer paint for ' + team);
  const { base, contrast, trim, bands, side } = customerPaint[team];
  const scale = layout.pxPerM;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, layout.width, layout.height);
  for (const p of layout.panels) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(p.x - 4, p.y - 4, p.widthM * scale + 8, p.heightM * scale + 8);
    ctx.clip();
    if (p.id === 'top' || p.id === 'front' || p.id === 'rear') {
      // Wrap the same longitudinal bands from the nose to the deck lid.
      for (const [a, b, accent] of bands) {
        const [x, y] = carToTemplate(layout, p, [a, 0, -2.65]);
        const [endX, endY] = carToTemplate(layout, p, [b, 1.25, 2.65]);
        ctx.fillStyle = accent ? trim : contrast;
        ctx.fillRect(x, y, endX - x, endY - y);
      }
    } else {
      // Draw both sides in car space, then letter the sill in image space.
      const fill = (ink: string, ...points: Point[]) => {
        ctx.beginPath();
        for (const [z, h] of points) ctx.lineTo(...carToTemplate(layout, p, [0, h, z]));
        ctx.fillStyle = ink;
        ctx.fill();
      };
      switch (side) {
        case 'sweep':
          fill(contrast, [2.6, .21], [2.6, .32], [.55, .4], [-2.6, 1.09], [-2.6, .68]);
          fill(trim, [1.8, .35], [.5, .45], [-2.6, 1.16], [-2.6, 1.13], [.5, .42]);
          break;
        case 'summits':
          fill(contrast, [2.6, .2], [1, .31], [.49, .59], [0, .42], [-.83, 1.05], [-2.6, .3], [-2.6, .19]);
          fill(trim, [.55, .22], [-.84, .9], [-2.6, .21], [-1, .43]);
          break;
        case 'sash':
          fill(contrast, [1.32, 0], [-.35, 1.2], [-1.46, 1.2], [.21, 0]);
          fill(trim, [.08, 0], [-1.59, 1.2], [-1.83, 1.2], [-.16, 0]);
          break;
        case 'fins':
          for (const z of [-1.24, -.62, 0, .62]) {
            fill(z === 0 ? trim : contrast, [z, 0], [z - .42, 0], [z - 1, .89], [z - .86, .89]);
          }
      }
      const [x, y] = carToTemplate(layout, p, [0, .235, 0]);
      ctx.fillStyle = contrast;
      ctx.fillRect(x - 2.6 * scale, y - .09 * scale, 5.2 * scale, .18 * scale);
      ctx.fillStyle = base;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'italic 900 ' + Math.round(.16 * scale) + 'px sans-serif';
      ctx.fillText(team.toUpperCase(), x, y, 1.25 * scale);
    }
    ctx.restore();
  }
}
