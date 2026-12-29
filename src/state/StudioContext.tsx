import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { clonePaperStages, PAPER_FINGERPRINT, paperFingerprint, PRESET_WINRATE } from '../data/paper'
import { defaultSheet, isPaperTemplate, templateById } from '../data/templates'
import { evaluatePaper } from '../engine/evaluate'
import { monteCarloWinrate } from '../engine/monteCarlo'
import { economicFactor, lossScale } from '../engine/criticTopsis'
import { clearStore, loadStore, saveStore, setStorageUser, upsertProject } from '../storage/local'
import { loadFontDefault } from '../theme/fontDefault'
import { clampFontSize, titleSizeOf, withFontSize } from '../theme/fonts'
import { defaultStyle, normalizeStyle } from '../theme/presets'
import type { CustomPalette, FigureStyle, PaperStage, ProjectSnapshot, Sheet, TemplateId } from '../types'

type StudioState = {
  templateId: TemplateId
  sheet: Sheet
  stages: PaperStage[]
  style: FigureStyle
  projects: ProjectSnapshot[]
  palettes: CustomPalette[]
  sampleCount: number
  usePresetWinrate: boolean
  liveWinrate: Record<string, Record<string, number>> | null
  mcBusy: boolean
}

type StudioApi = StudioState & {
  evaluation: ReturnType<typeof evaluatePaper>
  winrate: Record<string, Record<string, number>>
  loadTemplate: (id: TemplateId) => void
  setSheet: (sheet: Sheet) => void
  setStages: (stages: PaperStage[]) => void
  setStyle: (style: FigureStyle) => void
  setSampleCount: (count: number) => void
  runMonteCarlo: () => void
  saveProject: (name?: string) => void
  openProject: (id: string) => void
  resetAll: () => void
  addPalette: (palette: CustomPalette) => void
  applyComputedPlot: (
    templateId: TemplateId,
    options?: { sampleCount?: number; winrate?: Record<string, Record<string, number>> | null },
  ) => void
  loadSheetTemplate: (templateId: TemplateId, sheet: Sheet) => void
}

const StudioContext = createContext<StudioApi | null>(null)

function snapshotOf(state: Pick<StudioState, 'templateId' | 'sheet' | 'stages' | 'style'>, name: string): ProjectSnapshot {
  return {
    id: `${state.templateId}-${Date.now()}`,
    name,
    templateId: state.templateId,
    sheet: state.sheet,
    paperStages: state.stages,
    style: state.style,
    updatedAt: Date.now(),
  }
}

function withUserFont(style: FigureStyle, username: string): FigureStyle {
  const saved = loadFontDefault(username)
  const normalized = normalizeStyle(style)
  if (!saved) {
    return {
      ...normalized,
      fontSize: clampFontSize(normalized.fontSize),
      titleSize: titleSizeOf(normalized.fontSize),
    }
  }
  return withFontSize({ ...normalized, fontFamily: saved.fontFamily }, saved.fontSize)
}

function initialState(username: string): StudioState {
  const stored = loadStore()
  if (stored.current) {
    return {
      templateId: stored.current.templateId,
      sheet: stored.current.sheet,
      stages: stored.current.paperStages?.length ? stored.current.paperStages : clonePaperStages(),
      style: withUserFont(stored.current.style, username),
      projects: stored.projects,
      palettes: stored.palettes,
      sampleCount: 20000,
      usePresetWinrate: paperFingerprint(stored.current.paperStages ?? clonePaperStages()) === PAPER_FINGERPRINT,
      liveWinrate: null,
      mcBusy: false,
    }
  }
  return {
    templateId: 'e-critic-heatmap',
    sheet: defaultSheet('grouped-bar-error'),
    stages: clonePaperStages(),
    style: withUserFont(defaultStyle('e-critic-heatmap'), username),
    projects: stored.projects,
    palettes: stored.palettes,
    sampleCount: 20000,
    usePresetWinrate: true,
    liveWinrate: null,
    mcBusy: false,
  }
}

export function StudioProvider({ children, username }: { children: ReactNode; username: string }) {
  setStorageUser(username)
  const [state, setState] = useState<StudioState>(() => initialState(username))
  const evaluation = useMemo(() => evaluatePaper(state.stages), [state.stages])

  const winrate = useMemo(() => {
    if (state.usePresetWinrate && paperFingerprint(state.stages) === PAPER_FINGERPRINT && !state.liveWinrate) {
      return PRESET_WINRATE
    }
    if (state.liveWinrate) return state.liveWinrate
    const g0=lossScale(state.stages.flatMap(stage=>stage.gpr))
    return Object.fromEntries(state.stages.map((stage,index)=>{
      const rates=monteCarloWinrate(stage.values,state.sampleCount,42+index,stage.gpr.map(v=>economicFactor(v,g0)))
      return [stage.id,Object.fromEntries(stage.modes.map((mode,i)=>[mode,rates[i]??0]))]
    }))
  }, [state.liveWinrate, state.stages, state.usePresetWinrate,state.sampleCount])

  useEffect(() => {
    const current = snapshotOf(state, templateById(state.templateId).name)
    current.id = 'current'
    const stored = loadStore()
    saveStore({ ...stored, projects: state.projects, palettes: state.palettes, current })
  }, [state])

  const api: StudioApi = {
    ...state,
    evaluation,
    winrate,
    loadTemplate(id) {
      setState((prev) => ({
        ...prev,
        templateId: id,
        sheet: isPaperTemplate(id) ? prev.sheet : defaultSheet(id),
        style: withUserFont(defaultStyle(id), username),
        liveWinrate: null,
        usePresetWinrate: paperFingerprint(prev.stages) === PAPER_FINGERPRINT,
      }))
    },
    setSheet(sheet) {
      setState((prev) => ({ ...prev, sheet }))
    },
    setStages(stages) {
      const same = paperFingerprint(stages) === PAPER_FINGERPRINT
      setState((prev) => ({
        ...prev,
        stages,
        usePresetWinrate: same,
        liveWinrate: null,
      }))
    },
    setStyle(style) {
      setState((prev) => ({ ...prev, style: normalizeStyle(style) }))
    },
    setSampleCount(count) {
      setState((prev) => ({ ...prev, sampleCount: count, liveWinrate:null, usePresetWinrate:false }))
    },
    runMonteCarlo() {
      setState((prev) => ({ ...prev, mcBusy: true }))
      window.setTimeout(() => {
        setState((prev) => {
          const live: Record<string, Record<string, number>> = {}
          const g0=lossScale(prev.stages.flatMap(stage=>stage.gpr))
          prev.stages.forEach((stage, index) => {
            const rates = monteCarloWinrate(stage.values, prev.sampleCount, 42 + index, stage.gpr.map(v=>economicFactor(v,g0)))
            live[stage.id] = Object.fromEntries(stage.modes.map((mode, modeIndex) => [mode, rates[modeIndex] ?? 0]))
          })
          return { ...prev, liveWinrate: live, usePresetWinrate: false, mcBusy: false }
        })
      }, 20)
    },
    saveProject(name) {
      setState((prev) => {
        const project = snapshotOf(prev, name || templateById(prev.templateId).name)
        const stored = upsertProject({ projects: prev.projects, palettes: prev.palettes, current: project }, project)
        return { ...prev, projects: stored.projects }
      })
    },
    openProject(id) {
      setState((prev) => {
        const project = prev.projects.find((item) => item.id === id)
        if (!project) return prev
        return {
          ...prev,
          templateId: project.templateId,
          sheet: project.sheet,
          stages: project.paperStages,
          style: normalizeStyle(project.style),
          liveWinrate: null,
          usePresetWinrate: paperFingerprint(project.paperStages) === PAPER_FINGERPRINT,
        }
      })
    },
    resetAll() {
      clearStore()
      setState({
        templateId: 'e-critic-heatmap',
        sheet: defaultSheet('grouped-bar-error'),
        stages: clonePaperStages(),
        style: withUserFont(defaultStyle('e-critic-heatmap'), username),
        projects: [],
        palettes: [],
        sampleCount: 20000,
        usePresetWinrate: true,
        liveWinrate: null,
        mcBusy: false,
      })
    },
    addPalette(palette) {
      setState((prev) => ({ ...prev, palettes: [palette, ...prev.palettes.filter((item) => item.id !== palette.id)] }))
    },
    loadSheetTemplate(templateId, sheet) {
      setState((prev) => ({
        ...prev,
        templateId,
        sheet,
        style: withUserFont(defaultStyle(templateId), username),
      }))
    },
    applyComputedPlot(templateId, options) {
      setState((prev) => {
        const sampleCount = options?.sampleCount ?? prev.sampleCount
        const same = paperFingerprint(prev.stages) === PAPER_FINGERPRINT
        const usePreset = same && sampleCount === 20000 && !options?.winrate
        return {
          ...prev,
          templateId,
          style: withUserFont(defaultStyle(templateId), username),
          sampleCount,
          liveWinrate: usePreset ? null : (options?.winrate ?? prev.liveWinrate),
          usePresetWinrate: usePreset,
        }
      })
    },
  }

  return <StudioContext.Provider value={api}>{children}</StudioContext.Provider>
}

export function useStudio(): StudioApi {
  const value = useContext(StudioContext)
  if (!value) throw new Error('StudioContext missing')
  return value
}
