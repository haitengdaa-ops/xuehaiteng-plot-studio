import { useState } from 'react'
import type { PaperStage } from '../types'

type Props = {
  stages: PaperStage[]
  onChange: (stages: PaperStage[]) => void
}

export function PaperTable({ stages, onChange }: Props) {
  const [stageId, setStageId] = useState(stages[0]?.id ?? 'T0')
  const stage = stages.find((item) => item.id === stageId) ?? stages[0]

  const update = (next: PaperStage) => {
    onChange(stages.map((item) => (item.id === next.id ? next : item)))
  }

  if (!stage) return null

  return (
    <div className="data-table">
      <div className="stage-switch" role="tablist" aria-label="实验阶段">
        {stages.map((item) => (
          <button
            key={item.id}
            type="button"
            title={item.label}
            className={item.id === stage.id ? 'active' : ''}
            onClick={() => setStageId(item.id)}
          >
            {item.id}
          </button>
        ))}
      </div>
      <p className="inspector-hint">{stage.label} · 修改后立即重算</p>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>模式</th>
              {stage.indicators.map((name) => (
                <th key={name}>{name}</th>
              ))}
              <th>GPR</th>
            </tr>
          </thead>
          <tbody>
            {stage.modes.map((mode, row) => (
              <tr key={mode}>
                <td className="mode-name">{mode}</td>
                {stage.indicators.map((name, col) => (
                  <td key={name}>
                    <input
                      value={String(stage.values[row][col])}
                      onChange={(event) => {
                        const value = Number(event.target.value)
                        const values = stage.values.map((line, index) =>
                          index === row ? line.map((cell, colIndex) => (colIndex === col ? value : cell)) : line,
                        )
                        update({ ...stage, values })
                      }}
                    />
                  </td>
                ))}
                <td>
                  <input
                    value={String(stage.gpr[row])}
                    onChange={(event) => {
                      const value = Number(event.target.value)
                      update({
                        ...stage,
                        gpr: stage.gpr.map((cell, index) => (index === row ? value : cell)),
                      })
                    }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
