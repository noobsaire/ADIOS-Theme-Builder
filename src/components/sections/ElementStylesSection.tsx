import { useThemeStore } from '../../state/themeStore';
import { ColorField } from '../ui/ColorField';

export function ElementStylesSection() {
  const styles = useThemeStore((s) => s.config.elementStyles);
  const updateConfig = useThemeStore((s) => s.updateConfig);

  const update = (key: keyof typeof styles, value: string) =>
    updateConfig((prev) => ({
      ...prev,
      elementStyles: { ...prev.elementStyles, [key]: value },
    }));

  return (
    <div className="space-y-4">
      <div>
        <p className="mb-2 text-[11.5px] font-semibold text-slate-700">Cards</p>
        <div className="grid grid-cols-2 gap-2.5">
          <ColorField
            label="Surface"
            value={styles.cardBackground}
            onChange={(value) => update('cardBackground', value)}
          />
          <ColorField
            label="Border"
            value={styles.cardBorder}
            onChange={(value) => update('cardBorder', value)}
          />
        </div>
      </div>
      <div>
        <p className="mb-2 text-[11.5px] font-semibold text-slate-700">Forms</p>
        <div className="grid grid-cols-2 gap-2.5">
          <ColorField
            label="Field surface"
            value={styles.formBackground}
            onChange={(value) => update('formBackground', value)}
          />
          <ColorField
            label="Field border"
            value={styles.formBorder}
            onChange={(value) => update('formBorder', value)}
          />
        </div>
      </div>
      <div>
        <p className="mb-2 text-[11.5px] font-semibold text-slate-700">Contacts table</p>
        <div className="grid grid-cols-2 gap-2.5">
          <ColorField
            label="Header"
            value={styles.tableHeaderBackground}
            onChange={(value) => update('tableHeaderBackground', value)}
          />
          <ColorField
            label="Row hover"
            value={styles.tableRowHoverBackground}
            onChange={(value) => update('tableRowHoverBackground', value)}
          />
          <ColorField
            label="Table border"
            value={styles.tableBorder}
            onChange={(value) => update('tableBorder', value)}
          />
        </div>
      </div>
      <div>
        <p className="mb-2 text-[11.5px] font-semibold text-slate-700">Outbound messages</p>
        <div className="grid grid-cols-2 gap-2.5">
          <ColorField
            label="Bubble"
            value={styles.outboundBubbleBackground}
            onChange={(value) => update('outboundBubbleBackground', value)}
          />
          <ColorField
            label="Message text"
            value={styles.outboundBubbleText}
            onChange={(value) => update('outboundBubbleText', value)}
          />
        </div>
      </div>
      <p className="text-[10.5px] leading-relaxed text-slate-500">
        Buttons and navigation keep their own controls in Buttons &amp; Privacy and Navigation Menu Style.
      </p>
    </div>
  );
}
