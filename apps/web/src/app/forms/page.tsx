'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import Header from '@/components/layout/header'
import { useAccount } from '@/contexts/account-context'
import { api, type CreateManagedFormInput, type FormFieldInput, type ManagedForm } from '@/lib/api'
import type { Tag } from '@line-crm/shared'

const DEFAULT_FIELDS: FormFieldInput[] = [
  { name: 'name', label: 'お名前', type: 'text', required: true },
  { name: 'current_situation', label: '現在の状況・お悩み', type: 'textarea', required: true },
  { name: 'consultation_topic', label: '個別相談で聞きたいこと', type: 'textarea', required: true },
  { name: 'preferred_datetime', label: '希望する相談日時', type: 'textarea' },
  { name: 'notes', label: '連絡事項', type: 'textarea' },
]

function fieldKey(label: string, index: number) {
  const normalized = label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')
  return normalized || `question_${index + 1}`
}

export default function FormsPage() {
  const { selectedAccount } = useAccount()
  const [forms, setForms] = useState<ManagedForm[]>([])
  const [tags, setTags] = useState<Tag[]>([])
  const [showCreate, setShowCreate] = useState(false)
  const [editingForm, setEditingForm] = useState<ManagedForm | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [name, setName] = useState('個別相談お申込み')
  const [description, setDescription] = useState('個別相談のお申込み内容を教えてください。')
  const [fields, setFields] = useState<FormFieldInput[]>(DEFAULT_FIELDS)
  const [tagId, setTagId] = useState('')
  const [message, setMessage] = useState('お申込みありがとうございます。内容を確認のうえ、LINEでご連絡します。')

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [formsResult, tagsResult] = await Promise.all([api.forms.list(), api.tags.list()])
      if (formsResult.success) setForms(formsResult.data)
      if (tagsResult.success) setTags(tagsResult.data)
    } catch {
      setError('フォーム情報の取得に失敗しました。時間をおいて再度お試しください。')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const updateField = (index: number, patch: Partial<FormFieldInput>) => {
    setFields((current) => current.map((field, i) => (i === index ? { ...field, ...patch } : field)))
  }

  const closeEditor = () => {
    setShowCreate(false)
    setEditingForm(null)
  }

  const startCreate = () => {
    setName('個別相談お申込み')
    setDescription('個別相談のお申込み内容を教えてください。')
    setFields(DEFAULT_FIELDS)
    setTagId('')
    setMessage('お申込みありがとうございます。内容を確認のうえ、LINEでご連絡します。')
    setEditingForm(null)
    setShowCreate(true)
    setError(null)
  }

  const startEdit = (form: ManagedForm) => {
    setName(form.name)
    setDescription(form.description || '')
    setFields(form.fields)
    setTagId(form.onSubmitTagId || '')
    setMessage(form.onSubmitMessageContent || '')
    setEditingForm(form)
    setShowCreate(true)
    setError(null)
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!name.trim()) { setError('フォーム名を入力してください。'); return }
    if (fields.some((field) => !field.label.trim())) { setError('すべての質問文を入力してください。'); return }
    setSaving(true)
    setError(null)
    try {
      const payload: CreateManagedFormInput = {
        name: name.trim(),
        description: description.trim() || null,
        fields: fields.map((field, index) => ({ ...field, name: field.name || fieldKey(field.label, index) })),
        onSubmitTagId: tagId || null,
        onSubmitMessageType: message.trim() ? 'text' : null,
        onSubmitMessageContent: message.trim() || null,
        saveToMetadata: true,
        notionSyncEnabled: true,
      }
      const result = editingForm
        ? await api.forms.update(editingForm.id, payload)
        : await api.forms.create(payload)
      if (!result.success) throw new Error('save failed')
      setForms((current) => editingForm
        ? current.map((form) => form.id === result.data.id ? result.data : form)
        : [result.data, ...current])
      closeEditor()
    } catch {
      setError(editingForm ? 'フォームを更新できませんでした。入力内容を確認して再度お試しください。' : 'フォームを作成できませんでした。入力内容を確認して再度お試しください。')
    } finally {
      setSaving(false)
    }
  }

  const copyUrl = async (formId: string) => {
    if (!selectedAccount?.liffId) {
      setError('フォームURLを作成できません。現在選択中のLINEアカウントにLIFF IDを設定してから、もう一度お試しください。')
      return
    }

    try {
      const url = `https://liff.line.me/${selectedAccount.liffId}?page=form&id=${encodeURIComponent(formId)}`
      await navigator.clipboard.writeText(url)
      setCopiedId(formId)
      window.setTimeout(() => setCopiedId(null), 2000)
    } catch {
      setError('フォームURLをコピーできませんでした。時間をおいて再度お試しください。')
    }
  }

  const toggle = async (form: ManagedForm) => {
    try {
      const result = await api.forms.update(form.id, { isActive: !form.isActive })
      if (result.success) setForms((current) => current.map((item) => item.id === form.id ? result.data : item))
    } catch { setError('フォームの状態を変更できませんでした。') }
  }

  const remove = async (form: ManagedForm) => {
    if (!window.confirm(`「${form.name}」を削除しますか？回答も削除されます。`)) return
    try {
      await api.forms.delete(form.id)
      setForms((current) => current.filter((item) => item.id !== form.id))
    } catch { setError('フォームを削除できませんでした。') }
  }

  return (
    <div>
      <Header title="フォーム管理" description="LINE内で開く申込フォームを作成し、回答をNotionへ保存します。" />
      <div className="flex justify-end mb-5">
        <button onClick={startCreate} className="rounded-lg bg-[#06C755] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#05b94d]">
          + 新規フォーム
        </button>
      </div>
      {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</div>}

      {showCreate && (
        <form onSubmit={submit} className="mb-6 rounded-xl border border-gray-200 bg-white p-5 shadow-sm">
          <div className="mb-5 flex items-center justify-between"><h2 className="text-lg font-bold text-gray-900">{editingForm ? 'フォームを編集' : '個別相談フォームを作成'}</h2><button type="button" onClick={closeEditor} className="text-sm text-gray-500">閉じる</button></div>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="block text-sm font-medium text-gray-700">フォーム名<input value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2" required /></label>
            <label className="block text-sm font-medium text-gray-700">送信後の自動返信<textarea value={message} onChange={(e) => setMessage(e.target.value)} className="mt-1 min-h-20 w-full rounded-lg border border-gray-300 px-3 py-2" /></label>
          </div>
          <label className="mt-4 block text-sm font-medium text-gray-700">説明<textarea value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1 min-h-16 w-full rounded-lg border border-gray-300 px-3 py-2" /></label>
          <label className="mt-4 block text-sm font-medium text-gray-700">送信時に付けるタグ<select value={tagId} onChange={(e) => setTagId(e.target.value)} className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2"><option value="">付けない</option>{tags.map((tag) => <option value={tag.id} key={tag.id}>{tag.name}</option>)}</select></label>
          <div className="mt-5 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">回答はNotionの「個別相談」データベースへ自動保存されます。LINE内から開いた人は、自動的に本人と紐付きます。</div>
          <div className="mt-5"><p className="mb-2 text-sm font-semibold text-gray-800">質問項目</p><div className="space-y-2">{fields.map((field, index) => <div className="flex gap-2" key={`${field.name}-${index}`}><input value={field.label} onChange={(e) => updateField(index, { label: e.target.value })} className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm" placeholder="質問文" /><select value={field.type} onChange={(e) => updateField(index, { type: e.target.value as FormFieldInput['type'] })} className="rounded-lg border border-gray-300 px-2 text-sm"><option value="text">一行</option><option value="textarea">複数行</option><option value="email">メール</option></select><label className="flex items-center gap-1 whitespace-nowrap text-sm"><input type="checkbox" checked={Boolean(field.required)} onChange={(e) => updateField(index, { required: e.target.checked })} />必須</label><button type="button" onClick={() => setFields((current) => current.filter((_, i) => i !== index))} className="text-sm text-red-600">削除</button></div>)}</div><button type="button" onClick={() => setFields((current) => [...current, { name: '', label: '', type: 'textarea' }])} className="mt-3 text-sm font-medium text-[#06A94D]">+ 質問を追加</button></div>
          <div className="mt-6 flex justify-end gap-3"><button type="button" onClick={closeEditor} className="rounded-lg border border-gray-300 px-4 py-2 text-sm">キャンセル</button><button disabled={saving} className="rounded-lg bg-[#06C755] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{saving ? (editingForm ? '更新中...' : '作成中...') : (editingForm ? '保存する' : '作成する')}</button></div>
        </form>
      )}

      {loading ? <div className="text-sm text-gray-500">読み込み中...</div> : forms.length === 0 ? <div className="rounded-xl border border-gray-200 bg-white p-12 text-center text-sm text-gray-500">フォームはまだありません。「新規フォーム」から個別相談フォームを作成してください。</div> : <div className="overflow-hidden rounded-xl border border-gray-200 bg-white"><table className="w-full min-w-[700px]"><thead className="bg-gray-50 text-left text-xs text-gray-500"><tr><th className="px-4 py-3">フォーム名</th><th className="px-4 py-3">回答</th><th className="px-4 py-3">Notion</th><th className="px-4 py-3">状態</th><th className="px-4 py-3 text-right">操作</th></tr></thead><tbody className="divide-y divide-gray-100">{forms.map((form) => <tr key={form.id}><td className="px-4 py-3"><p className="font-medium text-gray-900">{form.name}</p><p className="text-xs text-gray-500">{form.description || '説明なし'}</p></td><td className="px-4 py-3 text-sm">{form.submitCount}件</td><td className="px-4 py-3 text-sm text-emerald-700">{form.notionSyncEnabled ? '保存する' : '保存しない'}</td><td className="px-4 py-3"><button onClick={() => void toggle(form)} className={`rounded-full px-2 py-1 text-xs ${form.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>{form.isActive ? '公開中' : '停止中'}</button></td><td className="px-4 py-3 text-right text-sm"><button onClick={() => void copyUrl(form.id)} className="mr-3 text-[#06A94D]">{copiedId === form.id ? 'コピー済み' : 'URLをコピー'}</button><button onClick={() => startEdit(form)} className="mr-3 text-blue-600">編集</button><Link href={`/form-submissions`} className="mr-3 text-blue-600">回答</Link><button onClick={() => void remove(form)} className="text-red-600">削除</button></td></tr>)}</tbody></table><p className="border-t border-gray-100 px-4 py-3 text-xs text-gray-500">URLは、現在選択中のLINEアカウントのLIFFで開くためのURLです。</p></div>}
    </div>
  )
}
