// Resume PDF Templates
import { ModernPDFTemplate } from "./cv/general-resumes/modern-pdf-template"
import { ClassicPDFTemplate } from "./cv/general-resumes/classic-pdf-template"
import { MinimalPDFTemplate } from "./cv/general-resumes/minimal-pdf-template"
import { ProfessionalPDFTemplate } from "./cv/general-resumes/professional-pdf-template"
import { ElegantPDFTemplate } from "./cv/general-resumes/elegant-pdf-template"
import { DarkPDFTemplate } from "./cv/general-resumes/dark-pdf-template"
import { GradientPDFTemplate } from "./cv/general-resumes/gradient-pdf-template"
import { TwoColumnPDFTemplate } from "./cv/general-resumes/two-column-pdf-template"
import { GradientGrayPDFTemplate } from "./cv/general-resumes/gradient-gray-pdf-template"
import { StandardCoverLetterPDFTemplate } from "./coverletter/standard-cover-letter-template"
import { ModernCoverLetterPDFTemplate } from "./coverletter/modern-cover-letter-template"
import { CreativeCoverLetterPDFTemplate } from "./coverletter/creative-cover-letter-template"
import { ProfessionalCoverLetterTemplate } from "./coverletter/professional-cover-letter-template"
import { ElegantCoverLetterTemplate } from "./coverletter/elegant-cover-letter-template"
import { DarkCoverLetterTemplate } from "./coverletter/dark-cover-letter-template"
import { GradientCoverLetterTemplate } from "./coverletter/gradient-cover-letter-template"
import { GermanLebenslaufTemplate } from "./cv/german-templates/GermanLebenslaufTemplate"
import { GermanModernLebenslaufTemplate } from "./cv/german-templates/GermanModernLebenslaufTemplate"
import { GermanTealWaveTemplate } from "./cv/german-templates/GermanTealWaveTemplate"
import { GermanSlateSplitTemplate } from "./cv/german-templates/GermanSlateSplitTemplate"
import { GermanRoseGoldTemplate } from "./cv/german-templates/GermanRoseGoldTemplate"
import { GermanTimelineMinimalTemplate } from "./cv/german-templates/GermanTimelineMinimalTemplate"
import { GermanBurgundyDualTemplate } from "./cv/german-templates/GermanBurgundyDualTemplate"
import { GermanForestSlateTemplate } from "./cv/german-templates/GermanForestSlateTemplate"
import { IvyLeaguePDFTemplate } from "./cv/general-resumes/ivy-league-pdf-template"
import { MultiColorfulGradientPDFTemplate } from "./cv/other-resume/RandomColourTemplate"
import { PokemonTrainerTemplate } from "./cv/other-resume/PokemonTrainerTemplate"
import { WizardingScrollTemplate } from "./cv/other-resume/WizardingScrollTemplate"
import { RetroPokedexTemplate } from "./cv/other-resume/RetroPokedexTemplate"
import { CyberpunkHUDTemplate } from "./cv/other-resume/CyberpunkHUDTemplate"
import { MinimalCleanPDFTemplate } from "./cv/general-resumes/minimal-clean-pdf-template"
import { TechModernPDFTemplate } from "./cv/general-resumes/tech-modern-pdf-template"
import { MinimalCoverLetterPDFTemplate } from "./coverletter/minimal-cover-letter-template"
import { GermanAnschreibenTemplate } from "./coverletter/german-anschreiben-template"

// Cover Letter PDF Templates

// Export all templates
export {
  // Resume templates
  ModernPDFTemplate,
  ClassicPDFTemplate,
  MinimalPDFTemplate,
  ProfessionalPDFTemplate,
  ElegantPDFTemplate,
  DarkPDFTemplate,
  GradientPDFTemplate,
  TwoColumnPDFTemplate,
  GradientGrayPDFTemplate,
  GermanLebenslaufTemplate,
  GermanModernLebenslaufTemplate,
  GermanTealWaveTemplate,
  GermanSlateSplitTemplate,
  GermanRoseGoldTemplate,
  GermanTimelineMinimalTemplate,
  GermanBurgundyDualTemplate,
  GermanForestSlateTemplate,
  IvyLeaguePDFTemplate,
  MinimalCleanPDFTemplate,
  TechModernPDFTemplate,
  PokemonTrainerTemplate,
  WizardingScrollTemplate,
  RetroPokedexTemplate,
  CyberpunkHUDTemplate,
  // Cover letter templates
  StandardCoverLetterPDFTemplate,
  ModernCoverLetterPDFTemplate,
  CreativeCoverLetterPDFTemplate,
  ProfessionalCoverLetterTemplate,
  ElegantCoverLetterTemplate,
  DarkCoverLetterTemplate,
  GradientCoverLetterTemplate,
  MinimalCoverLetterPDFTemplate,
  GermanAnschreibenTemplate,
  MultiColorfulGradientPDFTemplate
}

import React from "react"
import { sanitizeResumeData } from "@/lib/sanitize-resume-data"
import { sanitizeCoverLetterData } from "@/lib/sanitize-cover-letter-data"
import type { ResumeData, CoverLetterData } from "@/lib/types"
import { localizeResumePdfElement } from "@/lib/resume-section-titles"
import { appendWhiteFontingToDocument, DEFAULT_WHITE_FONTING_PROMPT, WhiteFontingPdf } from "./white-fonting"

export { appendWhiteFontingToDocument, DEFAULT_WHITE_FONTING_PROMPT, WhiteFontingPdf }

export function createSafeResumeTemplate(RawTemplate: any) {
  const SafeComponent = (props: { resumeData: ResumeData; language?: string; [key: string]: any }) => {
    const rawData = props?.resumeData
    const lang = (props?.language || rawData?.language || "en").toLowerCase()
    const safeData = sanitizeResumeData({ ...rawData, language: lang })
    const rendered = typeof RawTemplate === "function"
      ? RawTemplate({ ...props, resumeData: safeData, language: lang })
      : React.createElement(RawTemplate, { ...props, resumeData: safeData, language: lang })
    const localized = localizeResumePdfElement(rendered, lang)
    return appendWhiteFontingToDocument(localized, safeData.whiteFonting)
  }
  SafeComponent.displayName = `SafeTemplate(${RawTemplate.displayName || RawTemplate.name || "Template"})`
  return SafeComponent
}

export function createSafeCoverLetterTemplate(RawTemplate: any) {
  const SafeComponent = (props: { coverLetterData: CoverLetterData; [key: string]: any }) => {
    const safeData = sanitizeCoverLetterData(props?.coverLetterData)
    const rendered = typeof RawTemplate === "function"
      ? RawTemplate({ ...props, coverLetterData: safeData })
      : React.createElement(RawTemplate, { ...props, coverLetterData: safeData })
    return appendWhiteFontingToDocument(rendered, safeData.whiteFonting)
  }
  SafeComponent.displayName = `SafeCoverLetterTemplate(${RawTemplate.displayName || RawTemplate.name || "Template"})`
  return SafeComponent
}

// Template Mappings - Resume
// Export this first to avoid circular dependency with types.ts
export const resumeTemplates = {
  modern: createSafeResumeTemplate(ModernPDFTemplate),
  classic: createSafeResumeTemplate(ClassicPDFTemplate),
  minimal: createSafeResumeTemplate(MinimalPDFTemplate),
  professional: createSafeResumeTemplate(ProfessionalPDFTemplate),
  elegant: createSafeResumeTemplate(ElegantPDFTemplate),
  dark: createSafeResumeTemplate(DarkPDFTemplate),
  gradient: createSafeResumeTemplate(GradientPDFTemplate),
  "two-column": createSafeResumeTemplate(TwoColumnPDFTemplate),
  "gradient-gray": createSafeResumeTemplate(GradientGrayPDFTemplate),
  "german-cv": createSafeResumeTemplate(GermanLebenslaufTemplate),
  "german-modern": createSafeResumeTemplate(GermanModernLebenslaufTemplate),
  "german-teal-wave": createSafeResumeTemplate(GermanTealWaveTemplate),
  "german-slate-split": createSafeResumeTemplate(GermanSlateSplitTemplate),
  "german-rose-gold": createSafeResumeTemplate(GermanRoseGoldTemplate),
  "german-timeline-minimal": createSafeResumeTemplate(GermanTimelineMinimalTemplate),
  "german-burgundy-dual": createSafeResumeTemplate(GermanBurgundyDualTemplate),
  "german-forest-slate": createSafeResumeTemplate(GermanForestSlateTemplate),
  "ivy-league": createSafeResumeTemplate(IvyLeaguePDFTemplate),
  "engineering-ats": createSafeResumeTemplate(IvyLeaguePDFTemplate),
  "minimal-clean": createSafeResumeTemplate(MinimalCleanPDFTemplate),
  "tech-modern": createSafeResumeTemplate(TechModernPDFTemplate),
  "multi-colour": createSafeResumeTemplate(MultiColorfulGradientPDFTemplate),
  "pokemon-trainer": createSafeResumeTemplate(PokemonTrainerTemplate),
  "wizarding-scroll": createSafeResumeTemplate(WizardingScrollTemplate),
  "retro-pokedex": createSafeResumeTemplate(RetroPokedexTemplate),
  "cyberpunk-hud": createSafeResumeTemplate(CyberpunkHUDTemplate),
} as const

// Template Mappings - Cover Letter
export const coverLetterTemplates = {
  standard: createSafeCoverLetterTemplate(StandardCoverLetterPDFTemplate),
  modern: createSafeCoverLetterTemplate(ModernCoverLetterPDFTemplate),
  creative: createSafeCoverLetterTemplate(CreativeCoverLetterPDFTemplate),
  professional: createSafeCoverLetterTemplate(ProfessionalCoverLetterTemplate),
  elegant: createSafeCoverLetterTemplate(ElegantCoverLetterTemplate),
  dark: createSafeCoverLetterTemplate(DarkCoverLetterTemplate),
  gradient: createSafeCoverLetterTemplate(GradientCoverLetterTemplate),
  "minimal": createSafeCoverLetterTemplate(MinimalCoverLetterPDFTemplate),
  "german-anschreiben": createSafeCoverLetterTemplate(GermanAnschreibenTemplate),
} as const

import { sortTemplates } from "@/lib/sorting"

// Sorted list of resume template keys based on deterministic registry order
export const sortedResumeTemplateKeys = sortTemplates(
  Object.keys(resumeTemplates).map((id) => ({ id, name: id }))
).map((t) => t.id as keyof typeof resumeTemplates)

// Get resume template by name
export function getResumeTemplate(templateName: string) {
  const raw = resumeTemplates[templateName as keyof typeof resumeTemplates] || resumeTemplates.modern
  return raw
}

// Get cover letter template by name
export function getCoverLetterTemplate(templateName: string) {
  const raw = coverLetterTemplates[templateName as keyof typeof coverLetterTemplates] || coverLetterTemplates.standard
  return raw
}