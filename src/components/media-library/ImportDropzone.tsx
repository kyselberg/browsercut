import { createSignal } from 'solid-js'
import type { Component } from 'solid-js'

interface Props {
  onFiles: (files: FileList) => void
  accept?: string
}

export const ImportDropzone: Component<Props> = (props) => {
  const [isDragging, setIsDragging] = createSignal(false)
  let inputRef: HTMLInputElement | undefined

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }

  const handleDragLeave = (e: DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }

  const handleDrop = (e: DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      props.onFiles(e.dataTransfer.files)
    }
  }

  const handleClick = () => {
    inputRef?.click()
  }

  const handleInputChange = (e: Event) => {
    const input = e.currentTarget as HTMLInputElement
    if (input.files && input.files.length > 0) {
      props.onFiles(input.files)
      // Reset so same file can be re-imported
      input.value = ''
    }
  }

  return (
    <div
      class={`border-2 border-dashed rounded cursor-pointer flex flex-col items-center justify-center gap-1 py-4 px-2 text-center transition-colors ${
        isDragging()
          ? 'border-blue-500 bg-blue-900/20 text-blue-400'
          : 'border-gray-600 hover:border-gray-500 text-gray-500 hover:text-gray-400'
      }`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      onClick={handleClick}
    >
      <span class="text-xs">Drop files here</span>
      <span class="text-xs">or click to browse</span>
      <input
        ref={inputRef}
        type="file"
        class="hidden"
        accept={props.accept}
        multiple
        onChange={handleInputChange}
      />
    </div>
  )
}
