import { motion } from 'framer-motion'
import { EASE_OUT } from '@/utils/constants'

const staggerItem = (delay) => ({
  initial: { opacity: 0, y: 8 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.4, ease: EASE_OUT, delay } },
})

export default function EmptyState({ icon: Icon, title, description, children, hint, headingLevel = 3 }) {
  // 1 when this is the whole page rather than part of one
  const Heading = headingLevel === 1 ? motion.h1 : motion.h3
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      {Icon && (
        <motion.div
          className="mb-4 flex size-11 items-center justify-center rounded-[10px] bg-orange-100 text-orange-800 dark:bg-orange-500/15 dark:text-orange-300"
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4, ease: EASE_OUT }}
        >
          <Icon size={20} aria-hidden="true" />
        </motion.div>
      )}
      <Heading
        className="mb-1.5 font-display text-3xl font-medium text-text-strong text-balance"
        {...staggerItem(0.08)}
      >
        {title}
      </Heading>
      {description && (
        <motion.p
          className="max-w-sm text-sm leading-relaxed text-text-default text-pretty"
          {...staggerItem(0.14)}
        >
          {description}
        </motion.p>
      )}
      {hint && (
        <motion.p
          className="text-xs text-gray-400 dark:text-gray-500 mt-2 max-w-sm"
          {...staggerItem(0.18)}
        >
          {hint}
        </motion.p>
      )}
      {children && (
        <motion.div className="mt-5" {...staggerItem(0.22)}>
          {children}
        </motion.div>
      )}
    </div>
  )
}
