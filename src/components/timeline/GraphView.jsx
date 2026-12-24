import { useState, useRef, useEffect } from 'react'
import { motion } from 'framer-motion'
import { useHotkeys } from 'react-hotkeys-hook'
import { GitBranch, ZoomIn, ZoomOut, Maximize2, X } from 'lucide-react'
import { getTagPalette, GRAPH_MAX_PEOPLE, GRAPH_NARROW_WIDTH, GRAPH_NARROW_LABEL_CHARS, GRAPH_ZOOM_MIN, GRAPH_ZOOM_MAX, MOTION_DURATION, EASE_OUT } from '@/utils/constants'
import { formatEventDate } from '@/utils/dateUtils'
import useTimelineStore from '@/store/useTimelineStore'
import { Tooltip } from '@/components/ui/Tooltip'
import PeopleLanes from './PeopleLanes'
import EmptyState from '@/components/shared/EmptyState'

/**
 * Relationship graph showing connections between people across events.
 * People are nodes; edges connect people who share events.
 * Edge weight = number of shared events. Pure SVG, circular layout.
 */
const clampZoom = (scale) => Math.max(GRAPH_ZOOM_MIN, Math.min(GRAPH_ZOOM_MAX, scale))

function ConnectionsWeb({ events }) {
  const containerRef = useRef(null)
  const [dimensions, setDimensions] = useState({ width: 800, height: 500 })
  const [selectedNode, setSelectedNode] = useState(null)
  const [hoveredNode, setHoveredNode] = useState(null)
  const [transform, setTransform] = useState({ x: 0, y: 0, scale: 1 })
  const pointers = useRef(new Map()) // pointers held down on the graph, by id
  const [revealed, setRevealed] = useState(false)

  // Stagger nodes in on mount (fresh each time the view is switched to, since
  // GraphView unmounts otherwise) — driven by state, not a CSS animation, so
  // it never fights the hover/dim opacity transition below.
  useEffect(() => {
    const raf = requestAnimationFrame(() => setRevealed(true))
    return () => cancelAnimationFrame(raf)
  }, [])

  useEffect(() => {
    if (!containerRef.current) return
    const obs = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setDimensions({ width, height: Math.max(height, 300) })
    })
    obs.observe(containerRef.current)
    return () => obs.disconnect()
  }, [])

  const isNarrow = dimensions.width < GRAPH_NARROW_WIDTH

  // Build graph data
  const { nodes, edges, peopleEvents, totalPeople } = (() => {
    let peopleSet = new Map() // person -> { count, tags }
    const edgeMap = new Map() // "a|b" -> { weight, events }
    const pEvents = new Map() // person -> [event]

    for (const evt of events) {
      for (const p of evt.people || []) {
        if (!peopleSet.has(p)) peopleSet.set(p, { count: 0, tags: new Set() })
        const entry = peopleSet.get(p)
        entry.count++
        evt.tags?.forEach((t) => entry.tags.add(t))

        if (!pEvents.has(p)) pEvents.set(p, [])
        pEvents.get(p).push(evt)
      }
    }

    // Cap to the most-connected people so the O(n²) edge pass stays bounded
    const totalPeople = peopleSet.size
    if (totalPeople > GRAPH_MAX_PEOPLE) {
      peopleSet = new Map(
        [...peopleSet.entries()]
          .sort((a, b) => b[1].count - a[1].count)
          .slice(0, GRAPH_MAX_PEOPLE)
      )
    }

    for (const evt of events) {
      const people = (evt.people || []).filter((p) => peopleSet.has(p))

      // Create edges between all pairs of people in this event
      for (let i = 0; i < people.length; i++) {
        for (let j = i + 1; j < people.length; j++) {
          const key = [people[i], people[j]].sort().join('|')
          if (!edgeMap.has(key)) edgeMap.set(key, { weight: 0, events: [] })
          const edge = edgeMap.get(key)
          edge.weight++
          edge.events.push(evt)
        }
      }
    }

    // Layout: circular
    const nodeList = []
    const centerX = dimensions.width / 2
    const centerY = dimensions.height / 2
    const radius = Math.min(dimensions.width, dimensions.height) * 0.35
    // A tall, narrow phone screen gets an oval, so names have room between rows
    const radiusY = isNarrow ? dimensions.height * 0.35 : radius
    const count = peopleSet.size

    let i = 0
    for (const [name, data] of peopleSet) {
      const angle = (2 * Math.PI * i) / count - Math.PI / 2
      nodeList.push({
        id: name,
        x: centerX + radius * Math.cos(angle),
        y: centerY + radiusY * Math.sin(angle),
        count: data.count,
        primaryTag: [...data.tags][0] || 'general',
      })
      i++
    }

    const edgeList = []
    for (const [key, data] of edgeMap) {
      const [a, b] = key.split('|')
      edgeList.push({ source: a, target: b, weight: data.weight, events: data.events })
    }

    return { nodes: nodeList, edges: edgeList, peopleEvents: pEvents, totalPeople }
  })()

  const nodeMap = (() => {
    const m = new Map()
    for (const n of nodes) m.set(n.id, n)
    return m
  })()

  // Zoom centered on mouse position — skip when scrolling inside the info panel
  const handleWheel = (e) => {
    if (e.target.closest('.graph-panel')) return
    e.preventDefault()
    const rect = containerRef.current.getBoundingClientRect()
    const mouseX = e.clientX - rect.left
    const mouseY = e.clientY - rect.top

    const delta = e.deltaY > 0 ? -0.08 : 0.08
    setTransform((t) => {
      const newScale = clampZoom(t.scale + delta)
      const ratio = newScale / t.scale
      // Zoom toward mouse position
      const newX = mouseX - (mouseX - t.x) * ratio
      const newY = mouseY - (mouseY - t.y) * ratio
      return { x: newX, y: newY, scale: newScale }
    })
  }

  const handleZoom = (delta) => {
    setTransform((t) => {
      const newScale = clampZoom(t.scale + delta)
      const ratio = newScale / t.scale
      // Zoom toward the actual center of the container (not a hardcoded point,
      // which drifted the graph off-center on non-default sizes).
      const cx = dimensions.width / 2
      const cy = dimensions.height / 2
      const newX = cx - (cx - t.x) * ratio
      const newY = cy - (cy - t.y) * ratio
      return { x: newX, y: newY, scale: newScale }
    })
  }

  const handleReset = () => {
    setTransform({ x: 0, y: 0, scale: 1 })
  }

  // One pointer pans, two pinch
  const handlePointerDown = (e) => {
    if (e.target.closest('.graph-panel')) return
    if (e.pointerType === 'mouse' && e.target.closest('.graph-node')) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
  }

  const handlePointerMove = (e) => {
    const held = pointers.current
    const last = held.get(e.pointerId)
    if (!last) return
    const now = { x: e.clientX, y: e.clientY }
    const other = [...held].find(([id]) => id !== e.pointerId)?.[1]
    held.set(e.pointerId, now)
    const dx = now.x - last.x
    const dy = now.y - last.y

    if (!other) {
      setTransform((t) => ({ ...t, x: t.x + dx, y: t.y + dy }))
      return
    }
    const spread = Math.hypot(last.x - other.x, last.y - other.y)
    if (spread === 0) return
    const factor = Math.hypot(now.x - other.x, now.y - other.y) / spread
    const rect = containerRef.current.getBoundingClientRect()
    const midX = (now.x + other.x) / 2 - rect.left
    const midY = (now.y + other.y) / 2 - rect.top
    setTransform((t) => {
      const scale = clampZoom(t.scale * factor)
      const ratio = scale / t.scale
      return { x: midX - (midX - t.x) * ratio, y: midY - (midY - t.y) * ratio, scale }
    })
  }

  const handlePointerEnd = (e) => {
    pointers.current.delete(e.pointerId)
  }

  // Active node = clicked (pinned) or hovered
  const activeNode = selectedNode || hoveredNode

  // Highlight edges connected to active node
  const highlightedEdges = (() => {
    if (!activeNode) return new Set()
    const s = new Set()
    for (const edge of edges) {
      if (edge.source === activeNode || edge.target === activeNode) {
        s.add(`${edge.source}|${edge.target}`)
      }
    }
    return s
  })()

  const connectedNodes = (() => {
    if (!activeNode) return new Set()
    const s = new Set()
    s.add(activeNode)
    for (const edge of edges) {
      if (edge.source === activeNode) s.add(edge.target)
      if (edge.target === activeNode) s.add(edge.source)
    }
    return s
  })()

  // Close selected node on Escape
  useHotkeys('escape', () => setSelectedNode(null), { enabled: !!selectedNode })

  if (nodes.length === 0) {
    return (
      <EmptyState
        icon={GitBranch}
        title="No people to graph"
        description="Add people to your events to see relationship connections."
        hint="People who share events will be connected in the graph."
      />
    )
  }

  const maxWeight = Math.max(...edges.map((e) => e.weight), 1)
  const activeData = activeNode ? nodeMap.get(activeNode) : null
  const activeEvents = activeNode ? peopleEvents.get(activeNode) || [] : []

  return (
    <div className="space-y-3">
      {/* Controls */}
      <div className="flex items-center gap-1">
        <Tooltip label="Zoom in">
          <button
            type="button"
            onClick={() => handleZoom(0.15)}
            aria-label="Zoom in"
            className="rounded-lg p-1.5 pointer-coarse:p-3 text-secondary hover:text-text-strong hover:bg-soft-accent transition-colors cursor-pointer"
          >
            <ZoomIn size={16} />
          </button>
        </Tooltip>
        <Tooltip label="Zoom out">
          <button
            type="button"
            onClick={() => handleZoom(-0.15)}
            aria-label="Zoom out"
            className="rounded-lg p-1.5 pointer-coarse:p-3 text-secondary hover:text-text-strong hover:bg-soft-accent transition-colors cursor-pointer"
          >
            <ZoomOut size={16} />
          </button>
        </Tooltip>
        <Tooltip label="Reset view">
          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset view"
            className="rounded-lg p-1.5 pointer-coarse:p-3 text-secondary hover:text-text-strong hover:bg-soft-accent transition-colors cursor-pointer"
          >
            <Maximize2 size={16} />
          </button>
        </Tooltip>
        <span className="ml-2 text-xs text-text-muted">
          {Math.round(transform.scale * 100)}%
        </span>
        <span className="mx-1 text-text-muted">·</span>
        <span className="text-xs text-text-muted">
          {nodes.length} {nodes.length === 1 ? 'person' : 'people'} · {edges.length} connection{edges.length !== 1 ? 's' : ''}
        </span>
      </div>

      {totalPeople > GRAPH_MAX_PEOPLE && (
        <p className="text-xs text-text-muted">
          Showing the {GRAPH_MAX_PEOPLE} most connected people of {totalPeople}
        </p>
      )}

      {/* SVG Graph */}
      <motion.div
        ref={containerRef}
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: MOTION_DURATION.SLOW, ease: EASE_OUT }}
        className="relative rounded-xl border border-gray-200/60 view-frame bg-surface overflow-hidden select-none cursor-grab active:cursor-grabbing"
        // At rest a finger still scrolls the page up and down past the graph
        style={{ touchAction: transform.scale === 1 ? 'pan-y' : 'none' }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        onPointerLeave={handlePointerEnd}
        onWheel={handleWheel}
      >
        <svg
          width={dimensions.width}
          height={dimensions.height}
          className="w-full h-full"
        >
          <g transform={`translate(${transform.x}, ${transform.y}) scale(${transform.scale})`}>
            {/* Edges */}
            {edges.map((edge) => {
              const source = nodeMap.get(edge.source)
              const target = nodeMap.get(edge.target)
              if (!source || !target) return null
              const key = `${edge.source}|${edge.target}`
              const isHighlighted = highlightedEdges.has(key)
              // At rest, heavier connections read darker — not just thicker
              const opacity = activeNode
                ? isHighlighted
                  ? 0.7
                  : 0.06
                : 0.3 + 0.4 * (edge.weight / maxWeight)
              const width = 1 + (edge.weight / maxWeight) * 4

              return (
                <line
                  key={key}
                  x1={source.x}
                  y1={source.y}
                  x2={target.x}
                  y2={target.y}
                  stroke={isHighlighted ? 'var(--color-secondary)' : 'var(--color-gray-500)'}
                  strokeWidth={width}
                  opacity={opacity}
                  strokeLinecap="round"
                  style={{ transition: 'opacity 0.3s ease, stroke 0.3s ease' }}
                />
              )
            })}

            {/* Edge weight labels (only when a node is active) */}
            {activeNode &&
              edges
                .filter(
                  (e) =>
                    (e.source === activeNode || e.target === activeNode) && e.weight > 1
                )
                .map((edge) => {
                  const source = nodeMap.get(edge.source)
                  const target = nodeMap.get(edge.target)
                  if (!source || !target) return null
                  const mx = (source.x + target.x) / 2
                  const my = (source.y + target.y) / 2
                  return (
                    <g key={`label-${edge.source}-${edge.target}`}>
                      <circle cx={mx} cy={my} r={10} fill="var(--color-surface)" stroke="var(--color-gray-200)" strokeWidth={1} />
                      <text
                        x={mx}
                        y={my + 3.5}
                        textAnchor="middle"
                        fontSize={9}
                        fontWeight={700}
                        fill="var(--color-secondary)"
                      >
                        {edge.weight}
                      </text>
                    </g>
                  )
                })}

            {/* Nodes */}
            {nodes.map((node, i) => {
              const palette = getTagPalette(node.primaryTag)
              const r = 8 + Math.min(node.count * 2, 14)
              const isActive = activeNode === node.id
              const isConnected = connectedNodes.has(node.id)
              const dimmed = activeNode && !isConnected
              const nodeOpacity = dimmed ? 0.15 : 1

              return (
                // Outer group handles the one-time staggered mount reveal; inner group
                // handles the hover/dim opacity — kept separate so the entrance delay
                // never lingers on later hover interactions.
                <g
                  key={node.id}
                  opacity={revealed ? 1 : 0}
                  style={{
                    transition: 'opacity 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
                    transitionDelay: `${Math.min(i, 15) * 20}ms`,
                  }}
                >
                <g
                  className="graph-node cursor-pointer"
                  onMouseEnter={() => {
                    if (!selectedNode) setHoveredNode(node.id)
                  }}
                  onMouseLeave={() => {
                    if (!selectedNode) setHoveredNode(null)
                  }}
                  onClick={(e) => {
                    e.stopPropagation()
                    setSelectedNode((prev) => (prev === node.id ? null : node.id))
                    setHoveredNode(null)
                  }}
                  style={{ transition: 'opacity 0.3s ease' }}
                  opacity={nodeOpacity}
                >
                  {/* Hover ring */}
                  {isActive && (
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={r + 6}
                      fill="none"
                      stroke={palette.activeBg}
                      strokeWidth={2}
                      opacity={0.4}
                    />
                  )}
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={r}
                    fill={isActive ? palette.activeBg : palette.bg}
                    stroke={palette.activeBg}
                    strokeWidth={2}
                  />
                  <text
                    x={node.x}
                    y={node.y + r + 17}
                    textAnchor="middle"
                    fontSize={13}
                    fontWeight={isActive ? 700 : 600}
                    // A surface-colored outline keeps connection lines from crossing the name
                    stroke="var(--color-surface)"
                    strokeWidth={5}
                    strokeLinejoin="round"
                    paintOrder="stroke"
                    fill="var(--color-text-strong)"
                  >
                    {isNarrow && !isActive && node.id.length > GRAPH_NARROW_LABEL_CHARS
                      ? `${node.id.slice(0, GRAPH_NARROW_LABEL_CHARS).trimEnd()}…`
                      : node.id}
                  </text>
                  <text
                    x={node.x}
                    y={node.y + 4}
                    textAnchor="middle"
                    fontSize={11}
                    fontWeight={700}
                    fill={isActive ? 'white' : palette.activeBg}
                  >
                    {node.count}
                  </text>
                </g>
                </g>
              )
            })}
          </g>
        </svg>

        {/* Info panel — click-pinned, scrollable */}
        {activeData && activeEvents.length > 0 && (
          <div
            className="graph-panel absolute top-3 right-3 w-64 bg-surface/95 backdrop-blur-md rounded-xl border border-gray-200/60 shadow-lg z-20 flex flex-col"
            style={{ maxHeight: 'calc(100% - 24px)' }}
          >
            <div className="flex items-start justify-between gap-2 px-4 pt-3 pb-2">
              <div>
                <p className="font-semibold text-sm text-gray-900">{activeData.id}</p>
                <p className="text-[11px] text-gray-400">
                  {activeData.count} event{activeData.count !== 1 ? 's' : ''}
                  {connectedNodes.size > 1 && ` · ${connectedNodes.size - 1} connection${connectedNodes.size - 1 !== 1 ? 's' : ''}`}
                </p>
              </div>
              {selectedNode && (
                <button
                  onClick={() => {
                    setSelectedNode(null)
                    setHoveredNode(null)
                  }}
                  type="button"
                  aria-label="Close"
                  className="tap-pad rounded-md p-1 text-gray-400 hover:text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer shrink-0"
                >
                  <X size={14} />
                </button>
              )}
            </div>
            <div className="flex-1 overflow-y-auto px-2 pb-2">
              {activeEvents.map((evt) => (
                <div
                  key={evt.id}
                  className="rounded-lg px-2.5 py-2 pointer-coarse:py-3 text-xs text-gray-700 hover:bg-gray-50 cursor-pointer transition-colors"
                  onClick={(e) => {
                    e.stopPropagation()
                    useTimelineStore.getState().openEventDetail(evt)
                  }}
                >
                  <span className="font-medium block leading-snug">{evt.title}</span>
                  <span className="text-[10px] text-gray-400">{formatEventDate(evt)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </motion.div>
    </div>
  )
}

const MODES = [['time', 'Over time'], ['web', 'Connections']]

/**
 * People view: who was there and when (PeopleLanes), or who shares events
 * with whom (ConnectionsWeb).
 */
function GraphView({ events }) {
  const [mode, setMode] = useState('time')

  if (!events.some((e) => e.people?.length > 0)) {
    return (
      <EmptyState
        icon={GitBranch}
        title="No people to graph"
        description="Add people to your events to see who was there, and when."
        hint="People who share events are joined up."
      />
    )
  }

  return (
    <div className="space-y-3">
      <div role="group" aria-label="Show people" className="inline-flex rounded-[10px] bg-gray-200/60 p-[3px] dark:bg-surface">
        {MODES.map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={mode === key}
            onClick={() => setMode(key)}
            className={`h-10 sm:h-8 rounded-[7px] px-3 text-[13px] transition-colors duration-150 cursor-pointer ${
              mode === key
                ? 'bg-surface font-medium text-text-strong shadow-sm dark:bg-surface-raised'
                : 'text-text-default hover:text-text-strong'
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {mode === 'time' ? <PeopleLanes events={events} /> : <ConnectionsWeb events={events} />}
    </div>
  )
}

export default GraphView
