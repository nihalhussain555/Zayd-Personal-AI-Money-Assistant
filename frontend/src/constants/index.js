import {
  Activity, BarChart3, LayoutDashboard, Receipt, Settings,
  ShoppingBag, Sparkles, Target, Wallet,
} from 'lucide-react'

export const PAGE_META = {
  '/dashboard': ['Overview', LayoutDashboard],
  '/activity': ['Daily activity', Activity],
  '/transactions': ['Transactions', Receipt],
  '/assistant': ['Zayd AI', Sparkles],
  '/categories': ['Categories', ShoppingBag],
  '/budgets': ['Budgets', Wallet],
  '/analytics': ['Analytics & reports', BarChart3],
  '/savings': ['Savings goals', Target],
  '/settings': ['Settings', Settings],
}

export const PAYMENT_METHODS = ['Cash', 'UPI', 'Debit Card', 'Credit Card', 'Bank Transfer', 'Other']
// The tracker is built around these two pockets, so transfers only move money between them.
export const TRANSFER_METHODS = ['UPI', 'Cash']
export const CHART_COLORS = ['#36785a', '#8eb8a0', '#d2a56d', '#88a6bf', '#b69bca', '#d68270']
export const DEFAULT_TIMEZONE = 'Asia/Kolkata'
export const DEFAULT_CURRENCY = 'INR'

export const TIMEZONE_OPTIONS = [
  ['Asia/Kolkata', 'Asia/Kolkata (IST)'],
  ['Asia/Dubai', 'Asia/Dubai'],
  ['Europe/London', 'Europe/London'],
  ['America/New_York', 'America/New_York'],
  ['UTC', 'UTC'],
]

// The API caps page_size at 100; this bounds how far one screen will paginate.
export const TRANSACTION_PAGE_SIZE = 100
export const TRANSACTION_FETCH_CAP = 1000

export const SUGGESTED_PROMPTS = [
  'How much did I spend today?',
  'Which category did I spend the most on?',
  'Compare this month with last month.',
  'How much money do I have remaining?',
  'I spent ₹150 on lunch.',
  'I received ₹2,000 from my parents.',
]

export const THEME_STORAGE_KEY = 'zayd.theme'
export const avatarKey = userId => `zayd.avatar.${userId}`
export const reminderKey = userId => `zayd.reminder.${userId}`
