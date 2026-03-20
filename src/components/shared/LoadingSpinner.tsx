import type { Component } from 'solid-js'

interface Props {
  message?: string
  size?: 'sm' | 'md' | 'lg'
}

export const LoadingSpinner: Component<Props> = (props) => {
  const sizeClass = () => ({
    sm: 'w-4 h-4',
    md: 'w-8 h-8',
    lg: 'w-12 h-12',
  }[props.size ?? 'md'])

  return (
    <div class="flex flex-col items-center gap-3">
      <div class={`${sizeClass()} border-2 border-gray-600 border-t-blue-400 rounded-full animate-spin`} />
      {props.message && (
        <p class="text-gray-400 text-sm">{props.message}</p>
      )}
    </div>
  )
}
