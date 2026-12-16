import type { InjectionKey } from 'vue'
import type Schema from 'schemastery'
import type { FieldAction } from '@maarc/core/models/schemas'

export interface ColorPickerHandle {
    closePanel?: () => void
}

export interface SchemaFormContext {
    registerColorPicker(handle: ColorPickerHandle): void
    unregisterColorPicker(handle: ColorPickerHandle): void
}

export const schemaFormContextKey: InjectionKey<SchemaFormContext> = Symbol('schemaConfigForm')

export type SchemaPathSegment = string | number

export interface SchemaChangePayload {
    path: SchemaPathSegment[]
    key: string
    value: any
    schema: Schema
}

export type SchemaCommitPayload = SchemaChangePayload

export interface SchemaActionPayload extends FieldAction {
    path: SchemaPathSegment[]
    key: string
}
