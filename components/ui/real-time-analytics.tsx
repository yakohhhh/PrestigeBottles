"use client"

import type React from "react"
import { useState, useEffect, useRef } from "react"

interface DataPoint {
  time: number
  value: number
}

export function Component() {
  const [data, setData] = useState<DataPoint[]>(() => {
    const initial: DataPoint[] = []
    for (let i = 0; i < 20; i++) {
      initial.push({
        time: Date.now() - (20 - i) * 1000,
        value: 30 + Math.random() * 40,
      })
    }
    return initial
  })
  const [hoveredPoint, setHoveredPoint] = useState<DataPoint | null>(null)
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 })
  const svgRef = useRef<SVGSVGElement>(null)

  const maxPoints = 30
  const width = 800
  const height = 300
  const padding = { top: 20, right: 20, bottom: 40, left: 50 }

  useEffect(() => {
    const interval = setInterval(() => {
      setData((prev) => {
        const newPoint: DataPoint = {
          time: Date.now(),
          value: Math.max(10, Math.min(90, prev[prev.length - 1]?.value + (Math.random() - 0.5) * 20 || 50)),
        }
        const updated = [...prev, newPoint]
        return updated.slice(-maxPoints)
      })
    }, 1000)

    return () => clearInterval(interval)
  }, [])

  const getX = (time: number) => {
    if (data.length < 2) return padding.left
    const minTime = data[0]?.time || 0
    const maxTime = data[data.length - 1]?.time || 1
    const range = maxTime - minTime || 1
    return padding.left + ((time - minTime) / range) * (width - padding.left - padding.right)
  }

  const getY = (value: number) => padding.top + (1 - value / 100) * (height - padding.top - padding.bottom)

  const getPath = () => {
    if (data.length < 2) return ""
    return data
      .map((point, i) => {
        const x = getX(point.time)
        const y = getY(point.value)
        return `${i === 0 ? "M" : "L"} ${x},${y}`
      })
      .join(" ")
  }

  const getAreaPath = () => {
    if (data.length < 2) return ""
    const linePath = getPath()
    const lastX = getX(data[data.length - 1].time)
    const firstX = getX(data[0].time)
    const bottomY = height - padding.bottom
    return `${linePath} L ${lastX},${bottomY} L ${firstX},${bottomY} Z`
  }

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!svgRef.current) return
    const rect = svgRef.current.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    setMousePos({ x, y })

    let closest: DataPoint | null = null
    let minDist = Number.POSITIVE_INFINITY
    data.forEach((point) => {
      const px = getX(point.time)
      const dist = Math.abs(px - x)
      if (dist < minDist && dist < 30) {
        minDist = dist
        closest = point
      }
    })
    setHoveredPoint(closest)
  }

  const currentValue = data[data.length - 1]?.value || 0

  return (
    <div
      style={{
        // NOTE: on enlève le fond noir et le "plein écran" pour que ça s'intègre à la landing
        minHeight: "auto",
        backgroundColor: "transparent",
        padding: 0,
        fontFamily: "system-ui, -apple-system, sans-mono",
      }}
    >
      <style jsx>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; r: 6; }
          50% { opacity: 0.7; r: 8; }
        }
        @keyframes drawLine {
          from { stroke-dashoffset: 1000; }
          to { stroke-dashoffset: 0; }
        }
        .flowing-line {
          stroke-dasharray: 1000;
          animation: drawLine 2s ease-out forwards;
        }
        .data-dot {
          animation: pulse 2s ease-in-out infinite;
        }
        .glow {
          filter: drop-shadow(0 0 8px rgba(99, 102, 241, 0.35));
        }
      `}</style>

      <div style={{ maxWidth: "900px", margin: "0 auto" }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            marginBottom: "24px",
          }}
        >
          <div>
            <h2 style={{ fontSize: "24px", fontWeight: 700, color: "#2B2B2B", marginBottom: 4 }}>
              Real-time Activity
            </h2>
            <p style={{ color: "#6B7280", fontSize: 14 }}>Live server performance metrics</p>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 12,
              padding: "12px 20px",
              backgroundColor: "rgba(255,255,255,0.8)",
              border: "1px solid #E0DDD9",
              borderRadius: 12,
            }}
          >
            <div
              style={{
                width: 10,
                height: 10,
                borderRadius: "50%",
                backgroundColor: "#22c55e",
                animation: "pulse 1.5s ease-in-out infinite",
              }}
            />
            <span style={{ color: "#6B7280", fontSize: 14 }}>Live</span>
            <span style={{ color: "#2B2B2B", fontSize: 24, fontWeight: 700, marginLeft: 8 }}>
              {currentValue.toFixed(1)}%
            </span>
          </div>
        </div>

        <div
          style={{
            backgroundColor: "rgba(255,255,255,0.75)",
            border: "1px solid #E0DDD9",
            borderRadius: 16,
            padding: 24,
            position: "relative",
          }}
        >
          <svg
            ref={svgRef}
            width="100%"
            height={height}
            viewBox={`0 0 ${width} ${height}`}
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setHoveredPoint(null)}
            style={{ cursor: "crosshair" }}
          >
            <defs>
              <linearGradient id="lineGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#6366f1" />
                <stop offset="50%" stopColor="#8b5cf6" />
                <stop offset="100%" stopColor="#a855f7" />
              </linearGradient>
              <linearGradient id="areaGradient" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#6366f1" stopOpacity="0.2" />
                <stop offset="100%" stopColor="#6366f1" stopOpacity="0" />
              </linearGradient>
            </defs>

            {[0, 25, 50, 75, 100].map((val) => (
              <g key={val}>
                <line
                  x1={padding.left}
                  y1={getY(val)}
                  x2={width - padding.right}
                  y2={getY(val)}
                  stroke="#E0DDD9"
                  strokeDasharray="4 4"
                />
                <text
                  x={padding.left - 10}
                  y={getY(val)}
                  fill="#6B7280"
                  fontSize="12"
                  textAnchor="end"
                  dominantBaseline="middle"
                >
                  {val}%
                </text>
              </g>
            ))}

            <path d={getAreaPath()} fill="url(#areaGradient)" />

            <path
              className="flowing-line glow"
              d={getPath()}
              fill="none"
              stroke="url(#lineGradient)"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {data.map((point, i) => (
              <circle
                key={point.time}
                className={i === data.length - 1 ? "data-dot" : ""}
                cx={getX(point.time)}
                cy={getY(point.value)}
                r={i === data.length - 1 ? 6 : 3}
                fill={i === data.length - 1 ? "#7A1E2C" : "#6366f1"}
                style={{
                  opacity: hoveredPoint?.time === point.time ? 1 : 0.7,
                  transition: "opacity 0.2s ease",
                }}
              />
            ))}

            {hoveredPoint && (
              <>
                <line
                  x1={getX(hoveredPoint.time)}
                  y1={padding.top}
                  x2={getX(hoveredPoint.time)}
                  y2={height - padding.bottom}
                  stroke="#7A1E2C"
                  strokeDasharray="4 4"
                  opacity="0.35"
                />
                <circle
                  cx={getX(hoveredPoint.time)}
                  cy={getY(hoveredPoint.value)}
                  r="8"
                  fill="none"
                  stroke="#7A1E2C"
                  strokeWidth="2"
                />
              </>
            )}
          </svg>

          {hoveredPoint && (
            <div
              style={{
                position: "absolute",
                left: getX(hoveredPoint.time),
                top: getY(hoveredPoint.value) - 60,
                transform: "translateX(-50%)",
                backgroundColor: "white",
                border: "1px solid #E0DDD9",
                borderRadius: 8,
                padding: "8px 12px",
                pointerEvents: "none",
                zIndex: 10,
                boxShadow: "0 10px 30px rgba(0,0,0,0.08)",
              }}
            >
              <div style={{ color: "#2B2B2B", fontWeight: 700, fontSize: 14 }}>
                {hoveredPoint.value.toFixed(1)}%
              </div>
              <div style={{ color: "#6B7280", fontSize: 12 }}>
                {new Date(hoveredPoint.time).toLocaleTimeString()}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
