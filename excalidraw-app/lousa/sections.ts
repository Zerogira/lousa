export interface SectionStep {
  frameIndex: number;
  nome: string;
}

export interface Section {
  titulo: string;
  icone: string;
  isLoose?: boolean;
  passos: SectionStep[];
}

export interface FrameLike {
  name?: string | null;
  customData?: Record<string, any>;
}

const stripNumberPrefix = (raw: string, fallbackIndex: number) => {
  const cleaned = (raw || `Passo ${fallbackIndex + 1}`)
    .replace(/^\s*\d+\s*[-.:)]\s*/, "")
    .trim();
  return cleaned || `Passo ${fallbackIndex + 1}`;
};

/**
 * Agrupa molduras em seções a partir do nome `Seção > Passo`.
 * Se nenhuma moldura tiver `>`, devolve uma única lista plana (compatível com a v1).
 */
export const buildSections = (frames: ReadonlyArray<FrameLike>): Section[] => {
  if (frames.length === 0) {
    return [];
  }

  const parsed = frames.map((frame, index) => {
    const cleaned = stripNumberPrefix(frame.name ?? "", index);
    const sepIdx = cleaned.indexOf(">");
    const customIcon =
      typeof frame.customData?.icone === "string"
        ? frame.customData.icone.trim()
        : "";

    if (sepIdx === -1) {
      return {
        frameIndex: index,
        hasSection: false,
        sectionTitle: cleaned,
        stepName: cleaned,
        customIcon,
      };
    }

    const sectionTitle = cleaned.slice(0, sepIdx).trim();
    const stepName = cleaned.slice(sepIdx + 1).trim() || sectionTitle;
    return {
      frameIndex: index,
      hasSection: true,
      sectionTitle,
      stepName,
      customIcon,
    };
  });

  const hasAnySection = parsed.some((item) => item.hasSection);
  if (!hasAnySection) {
    return [
      {
        titulo: "",
        icone: "1",
        isLoose: true,
        passos: parsed.map((item) => ({
          frameIndex: item.frameIndex,
          nome: item.stepName,
        })),
      },
    ];
  }

  const sections: Section[] = [];

  for (const item of parsed) {
    const prev = sections[sections.length - 1];
    if (
      item.hasSection &&
      !item.customIcon &&
      prev &&
      !prev.isLoose &&
      prev.titulo === item.sectionTitle
    ) {
      prev.passos.push({
        frameIndex: item.frameIndex,
        nome: item.stepName,
      });
      continue;
    }

    const nextNumber = String(sections.length + 1);
    sections.push({
      titulo: item.sectionTitle,
      icone: item.customIcon || nextNumber,
      ...(item.hasSection ? {} : { isLoose: true }),
      passos: [
        {
          frameIndex: item.frameIndex,
          nome: item.stepName,
        },
      ],
    });
  }

  return sections;
};

/**
 * Novo nome da moldura ao renomear um passo, mantendo o número no início
 * (se houver) e a seção no formato `Seção > Passo`.
 */
export const renomearPasso = (nomeAtual: string, novoPasso: string): string => {
  const passo = novoPasso.trim();
  const prefixo = nomeAtual.match(/^\s*\d+\s*[-.:)]\s*/)?.[0] ?? "";
  const resto = nomeAtual.slice(prefixo.length);
  const sepIdx = resto.indexOf(">");
  if (sepIdx === -1) {
    return `${prefixo}${passo}`;
  }
  return `${prefixo}${resto.slice(0, sepIdx).trim()} > ${passo}`;
};
