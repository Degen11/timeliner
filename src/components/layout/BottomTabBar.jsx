import { motion } from 'framer-motion'
import clsx from 'clsx'
import { List, Plus, Type, Image, Menu } from 'lucide-react'
import { SPRING } from '@/utils/constants'

const tabs = [
  { key: 'timeline', label: 'Timeline', icon: List },
  { key: 'import', label: 'Import', icon: Type },
  { key: 'add', label: 'Add', icon: Plus },
  { key: 'photos', label: 'Photos', icon: Image },
  { key: 'more', label: 'More', icon: Menu },
]

function BottomTabBar({ activeTab = 'timeline', onTabChange }) {
  return (
    <nav aria-label="Main" className="fixed bottom-0 left-0 right-0 z-40 bg-surface/95 backdrop-blur-lg border-t border-gray-200 lg:hidden safe-area-bottom safe-area-x">
      <div className="flex items-center justify-around h-16 short:h-12">
        {tabs.map(({ key, label, icon: Icon }) => {
          const isActive = activeTab === key
          const isAdd = key === 'add'

          if (isAdd) {
            return (
              <button
                key={key}
                onClick={() => onTabChange(key)}
                className="flex flex-1 flex-col short:flex-row items-center justify-center gap-1 short:gap-2 h-full cursor-pointer touch-target group"
                aria-label="Add event"
              >
                <span className="flex h-8 w-11 items-center justify-center rounded-[10px] bg-highlight group-active:scale-[0.92] transition-transform duration-150">
                  <Icon size={18} strokeWidth={2.5} className="text-ink" />
                </span>
                <span className="text-[10px] font-semibold leading-none text-text-strong">{label}</span>
              </button>
            )
          }

          return (
            <button
              key={key}
              onClick={() => onTabChange(key)}
              className={clsx(
                'relative flex flex-col short:flex-row items-center justify-center gap-1 short:gap-2 flex-1 h-full cursor-pointer transition-colors duration-150 touch-target active:opacity-70',
                isActive ? 'text-text-strong' : 'text-text-muted'
              )}
              aria-label={label}
              aria-current={isActive ? 'page' : undefined}
            >
              {isActive && (
                <motion.div
                  layoutId="tab-indicator"
                  className="absolute top-0 left-4 right-4 h-0.5 rounded-full bg-highlight"
                  transition={SPRING.SNAPPY}
                />
              )}
              <Icon size={20} />
              <span className="text-[10px] font-medium leading-none">{label}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}

export default BottomTabBar
