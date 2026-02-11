'use client'

import { useState, useEffect } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { getSchedule, pauseSchedule, resumeSchedule, triggerScheduledAgent, getScheduleHistory, cronToHuman } from '@/lib/scheduler'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Loader2, Settings, Plus, Trash2, ChevronDown, ChevronUp, Play, Pause, Clock, Calendar, Activity, CheckCircle, AlertCircle } from 'lucide-react'

// Theme variables with raw HSL values
const THEME_VARS = {
  '--background': '220 25% 7%',
  '--foreground': '220 15% 85%',
  '--card': '220 22% 10%',
  '--card-foreground': '220 15% 85%',
  '--popover': '220 20% 13%',
  '--popover-foreground': '220 15% 85%',
  '--primary': '220 80% 55%',
  '--primary-foreground': '0 0% 100%',
  '--secondary': '220 18% 16%',
  '--secondary-foreground': '220 15% 80%',
  '--accent': '160 70% 45%',
  '--accent-foreground': '0 0% 100%',
  '--destructive': '0 75% 55%',
  '--destructive-foreground': '0 0% 100%',
  '--muted': '220 15% 20%',
  '--muted-foreground': '220 12% 55%',
  '--border': '220 18% 18%',
  '--input': '220 15% 24%',
  '--ring': '220 80% 55%',
  '--chart-1': '220 80% 60%',
  '--chart-2': '160 70% 50%',
  '--chart-3': '280 60% 60%',
  '--chart-4': '35 85% 55%',
  '--chart-5': '0 75% 55%',
} as React.CSSProperties

// TypeScript interfaces from response schema
interface PortfolioSummary {
  total_stocks_analyzed: number
  overall_market_sentiment: string
  key_highlights: string[]
}

interface StockAnalysis {
  symbol: string
  company_name: string
  current_price: string
  day_performance: string
  recent_news: string
  analyst_rating: string
  price_target: string
  recommendation: string
}

interface AnalysisResult {
  portfolio_summary: PortfolioSummary
  stock_analyses: StockAnalysis[]
  market_trends: string
  actionable_recommendations: string[]
  email_subject: string
  email_body: string
}

interface AnalysisResponse {
  result: AnalysisResult
  timestamp: string
  analysis_date: string
}

interface Stock {
  symbol: string
  companyName: string
}

interface ScheduleData {
  _id: string
  agent_id: string
  cron_expression: string
  timezone: string
  is_active: boolean
  next_run?: string
  last_run?: string
}

interface HistoryItem {
  execution_id: string
  status: string
  executed_at: string
  error_message?: string
}

// Constants
const AGENT_ID = '698cdecf52e6602fdc799be5'
const SCHEDULE_ID = '698cded4ebe6fd87d1dcc12b'

// Markdown renderer for agent response text
function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm">{formatInline(line)}</p>
      })}
    </div>
  )
}

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? <strong key={i} className="font-semibold">{part}</strong> : part
  )
}

export default function Home() {
  // State management
  const [portfolio, setPortfolio] = useState<Stock[]>([])
  const [newSymbol, setNewSymbol] = useState('')
  const [email, setEmail] = useState('')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [scheduleExpanded, setScheduleExpanded] = useState(false)
  const [sampleDataEnabled, setSampleDataEnabled] = useState(false)
  const [loading, setLoading] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [analysisResult, setAnalysisResult] = useState<AnalysisResponse | null>(null)
  const [scheduleData, setScheduleData] = useState<ScheduleData | null>(null)
  const [scheduleHistory, setScheduleHistory] = useState<HistoryItem[]>([])
  const [error, setError] = useState<string | null>(null)

  // Load persisted data from localStorage
  useEffect(() => {
    const savedPortfolio = localStorage.getItem('portfolio')
    const savedEmail = localStorage.getItem('email')
    if (savedPortfolio) {
      try {
        setPortfolio(JSON.parse(savedPortfolio))
      } catch (e) {
        console.error('Failed to parse saved portfolio', e)
      }
    }
    if (savedEmail) setEmail(savedEmail)

    // Fetch schedule data
    fetchScheduleData()
  }, [])

  // Persist portfolio and email to localStorage
  useEffect(() => {
    localStorage.setItem('portfolio', JSON.stringify(portfolio))
  }, [portfolio])

  useEffect(() => {
    localStorage.setItem('email', email)
  }, [email])

  // Sample data
  useEffect(() => {
    if (sampleDataEnabled) {
      setPortfolio([
        { symbol: 'AAPL', companyName: 'Apple Inc.' },
        { symbol: 'GOOGL', companyName: 'Alphabet Inc.' },
        { symbol: 'MSFT', companyName: 'Microsoft Corporation' },
        { symbol: 'TSLA', companyName: 'Tesla, Inc.' },
        { symbol: 'NVDA', companyName: 'NVIDIA Corporation' }
      ])
      setEmail('investor@example.com')
      setAnalysisResult({
        result: {
          portfolio_summary: {
            total_stocks_analyzed: 5,
            overall_market_sentiment: 'Bullish with moderate volatility',
            key_highlights: [
              'Tech sector showing strong momentum with AI-driven growth',
              'NVDA leading with +3.2% gains on data center demand',
              'AAPL facing headwinds from supply chain concerns',
              'Overall portfolio up 1.8% for the day'
            ]
          },
          stock_analyses: [
            {
              symbol: 'AAPL',
              company_name: 'Apple Inc.',
              current_price: '$178.45',
              day_performance: '-0.8% ($1.42)',
              recent_news: 'Apple announces new Vision Pro pre-orders exceeding expectations. Analyst concerns about iPhone 15 demand in China.',
              analyst_rating: 'Buy (8/10 analysts)',
              price_target: '$195.00 (9.3% upside)',
              recommendation: 'Hold. Strong fundamentals but near-term headwinds. Wait for China data before adding.'
            },
            {
              symbol: 'GOOGL',
              company_name: 'Alphabet Inc.',
              current_price: '$142.30',
              day_performance: '+1.2% ($1.69)',
              recent_news: 'Google Cloud revenue beats estimates, AI integration showing traction. YouTube ad revenue rebounds.',
              analyst_rating: 'Strong Buy (9/10 analysts)',
              price_target: '$165.00 (16% upside)',
              recommendation: 'Buy. Undervalued relative to peers, strong AI positioning, cloud growth accelerating.'
            },
            {
              symbol: 'MSFT',
              company_name: 'Microsoft Corporation',
              current_price: '$412.80',
              day_performance: '+0.5% ($2.05)',
              recent_news: 'Azure growth remains robust at 29% YoY. Copilot AI subscriptions surpass 1M users.',
              analyst_rating: 'Buy (9/10 analysts)',
              price_target: '$450.00 (9% upside)',
              recommendation: 'Hold. Premium valuation justified by AI leadership. Good core holding.'
            },
            {
              symbol: 'TSLA',
              company_name: 'Tesla, Inc.',
              current_price: '$248.50',
              day_performance: '+2.1% ($5.12)',
              recent_news: 'Q4 deliveries exceed guidance. Cybertruck production ramping. Price cuts in China stabilizing demand.',
              analyst_rating: 'Hold (5/10 analysts)',
              price_target: '$265.00 (6.6% upside)',
              recommendation: 'Hold. High volatility. Wait for margin stabilization before increasing position.'
            },
            {
              symbol: 'NVDA',
              company_name: 'NVIDIA Corporation',
              current_price: '$738.90',
              day_performance: '+3.2% ($22.90)',
              recent_news: 'Data center revenue guidance raised on AI chip demand. New H200 chips launching Q1.',
              analyst_rating: 'Strong Buy (10/10 analysts)',
              price_target: '$850.00 (15% upside)',
              recommendation: 'Buy. AI infrastructure leader with sustained demand. Consider adding on any pullback.'
            }
          ],
          market_trends: '## Market Overview\n\nTech sector continues to outperform broader indices driven by AI enthusiasm and strong cloud infrastructure demand.\n\n### Key Trends\n\n- **AI Infrastructure**: Data center spending accelerating, benefiting NVDA, MSFT, GOOGL\n- **Interest Rate Sensitivity**: Market pricing in Fed pause, supporting growth stocks\n- **China Concerns**: Consumer tech facing headwinds from economic slowdown\n- **Valuation**: Tech multiples elevated but justified by earnings growth\n\n### Sector Rotation\n\nSmart money rotating into quality growth names with AI exposure. Defensive sectors seeing outflows.',
          actionable_recommendations: [
            'Consider taking partial profits on NVDA if position exceeds 25% of portfolio (risk management)',
            'Add to GOOGL position - best risk/reward in portfolio with 16% upside and strong fundamentals',
            'Set stop-loss on TSLA at $230 to protect against earnings volatility',
            'Monitor AAPL China sales data - potential buying opportunity if oversold',
            'Maintain balanced exposure across portfolio, avoid over-concentration in any single name'
          ],
          email_subject: 'Daily Portfolio Analysis - Feb 11, 2026: Tech Rally Continues (+1.8%)',
          email_body: 'Your portfolio gained 1.8% today, outperforming the S&P 500. NVDA led gains (+3.2%) on AI demand. Key action: Consider adding GOOGL with 16% upside potential.'
        },
        timestamp: '2026-02-11T14:30:00Z',
        analysis_date: 'February 11, 2026'
      })
    } else {
      setPortfolio([])
      setEmail('')
      setAnalysisResult(null)
    }
  }, [sampleDataEnabled])

  // Fetch schedule data
  const fetchScheduleData = async () => {
    try {
      const schedule = await getSchedule(SCHEDULE_ID)
      setScheduleData(schedule)

      const history = await getScheduleHistory(SCHEDULE_ID, 5)
      setScheduleHistory(Array.isArray(history) ? history : [])
    } catch (err) {
      console.error('Failed to fetch schedule data:', err)
    }
  }

  // Add stock to portfolio
  const handleAddStock = () => {
    const symbol = newSymbol.trim().toUpperCase()
    if (!symbol) return

    // Validation: 1-5 uppercase letters
    if (!/^[A-Z]{1,5}$/.test(symbol)) {
      setError('Stock symbol must be 1-5 uppercase letters')
      return
    }

    // Check for duplicates
    if (portfolio.some(s => s.symbol === symbol)) {
      setError('Stock already in portfolio')
      return
    }

    setPortfolio(prev => [...prev, { symbol, companyName: symbol }])
    setNewSymbol('')
    setError(null)
  }

  // Remove stock from portfolio
  const handleRemoveStock = (symbol: string) => {
    setPortfolio(prev => prev.filter(s => s.symbol !== symbol))
  }

  // Run analysis
  const handleRunAnalysis = async () => {
    if (portfolio.length === 0) {
      setError('Add at least one stock to analyze')
      return
    }

    setLoading(true)
    setActiveAgentId(AGENT_ID)
    setError(null)

    const symbols = portfolio.map(s => s.symbol).join(', ')
    const message = `Analyze these stocks: ${symbols}. Provide comprehensive analysis including current prices, performance, news, analyst ratings, and recommendations.`

    try {
      const result = await callAIAgent(message, AGENT_ID)

      if (result.success && result.response?.result) {
        setAnalysisResult({
          result: result.response.result,
          timestamp: result.response.timestamp ?? new Date().toISOString(),
          analysis_date: result.response.analysis_date ?? new Date().toLocaleDateString()
        })
      } else {
        setError('Analysis failed. Please try again.')
      }
    } catch (err) {
      setError('Failed to run analysis. Please check your connection.')
      console.error('Analysis error:', err)
    } finally {
      setLoading(false)
      setActiveAgentId(null)
    }
  }

  // Pause schedule
  const handlePauseSchedule = async () => {
    try {
      await pauseSchedule(SCHEDULE_ID)
      await fetchScheduleData()
    } catch (err) {
      setError('Failed to pause schedule')
      console.error('Pause error:', err)
    }
  }

  // Resume schedule
  const handleResumeSchedule = async () => {
    try {
      await resumeSchedule(SCHEDULE_ID)
      await fetchScheduleData()
    } catch (err) {
      setError('Failed to resume schedule')
      console.error('Resume error:', err)
    }
  }

  // Manual trigger
  const handleManualTrigger = async () => {
    if (portfolio.length === 0) {
      setError('Add at least one stock to analyze')
      return
    }

    setLoading(true)
    setError(null)

    const symbols = portfolio.map(s => s.symbol).join(', ')
    const message = `Analyze these stocks: ${symbols}. Provide comprehensive analysis including current prices, performance, news, analyst ratings, and recommendations.`

    try {
      await triggerScheduledAgent(AGENT_ID, message)
      await fetchScheduleData()
      setError(null)
    } catch (err) {
      setError('Failed to trigger analysis')
      console.error('Trigger error:', err)
    } finally {
      setLoading(false)
    }
  }

  // Save settings
  const handleSaveSettings = () => {
    // Validate email
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Please enter a valid email address')
      return
    }

    localStorage.setItem('email', email)
    setSettingsOpen(false)
    setError(null)
  }

  const isScheduleActive = scheduleData?.is_active ?? false
  const nextRun = scheduleData?.next_run
  const cronExpression = scheduleData?.cron_expression ?? '0 7 * * *'
  const timezone = scheduleData?.timezone ?? 'America/New_York'

  return (
    <div style={THEME_VARS} className="min-h-screen bg-background text-foreground">
      <div className="container mx-auto p-4 md:p-6 max-w-7xl">
        {/* Header */}
        <header className="flex items-center justify-between mb-6 pb-4 border-b border-border">
          <div>
            <h1 className="text-2xl font-semibold">Stock Portfolio Analyst</h1>
            <p className="text-sm text-muted-foreground mt-1">AI-powered daily portfolio analysis and recommendations</p>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <Label htmlFor="sample-toggle" className="text-sm text-muted-foreground cursor-pointer">Sample Data</Label>
              <Switch
                id="sample-toggle"
                checked={sampleDataEnabled}
                onCheckedChange={setSampleDataEnabled}
              />
            </div>
            <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" size="icon" className="border-border">
                  <Settings className="h-4 w-4" />
                  <span className="sr-only">Settings</span>
                </Button>
              </DialogTrigger>
              <DialogContent className="bg-card border-border">
                <DialogHeader>
                  <DialogTitle>Settings</DialogTitle>
                  <DialogDescription className="text-muted-foreground">
                    Configure your email and notification preferences
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label htmlFor="email">Email Address</Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="investor@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="bg-input border-border"
                    />
                    <p className="text-xs text-muted-foreground">Receive daily analysis reports at 7:00 AM ET</p>
                  </div>
                  <div className="space-y-2">
                    <Label>Schedule Configuration</Label>
                    <div className="text-sm text-muted-foreground space-y-1">
                      <p>Time: Daily at 7:00 AM</p>
                      <p>Timezone: {timezone}</p>
                    </div>
                  </div>
                  {error && (
                    <div className="text-sm text-destructive flex items-center gap-2">
                      <AlertCircle className="h-4 w-4" />
                      {error}
                    </div>
                  )}
                  <div className="flex gap-2 pt-4">
                    <Button onClick={handleSaveSettings} className="bg-primary text-primary-foreground">
                      Save Settings
                    </Button>
                    <Button onClick={() => setSettingsOpen(false)} variant="outline" className="border-border">
                      Cancel
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          </div>
        </header>

        <main className="space-y-6">
          {/* Schedule Status Banner */}
          <Card className="bg-card border-border">
            <CardContent className="p-4">
              <div className="flex items-center justify-between flex-wrap gap-4">
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    {isScheduleActive ? (
                      <>
                        <div className="h-2 w-2 rounded-full bg-accent animate-pulse" />
                        <Badge className="bg-accent text-accent-foreground">
                          <CheckCircle className="h-3 w-3 mr-1" />
                          Active
                        </Badge>
                      </>
                    ) : (
                      <>
                        <div className="h-2 w-2 rounded-full bg-chart-4" />
                        <Badge className="bg-chart-4 text-background">
                          <Pause className="h-3 w-3 mr-1" />
                          Paused
                        </Badge>
                      </>
                    )}
                  </div>
                  <div className="text-sm text-muted-foreground">
                    {nextRun ? (
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        Next analysis: {new Date(nextRun).toLocaleString()}
                      </span>
                    ) : (
                      <span>No upcoming runs scheduled</span>
                    )}
                  </div>
                </div>
                <Button
                  onClick={handleManualTrigger}
                  disabled={loading || portfolio.length === 0}
                  className="bg-primary text-primary-foreground"
                  size="sm"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-3 w-3 mr-2 animate-spin" />
                      Running...
                    </>
                  ) : (
                    <>
                      <Play className="h-3 w-3 mr-2" />
                      Run Now
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Portfolio Management */}
          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="text-lg">Portfolio Stocks</CardTitle>
              <CardDescription className="text-muted-foreground">
                Add stocks to track and analyze
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Add Stock Input */}
              <div className="flex gap-2">
                <div className="flex-1">
                  <Input
                    placeholder="Enter stock symbol (e.g., AAPL)"
                    value={newSymbol}
                    onChange={(e) => setNewSymbol(e.target.value.toUpperCase())}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddStock()}
                    className="bg-input border-border"
                  />
                </div>
                <Button onClick={handleAddStock} className="bg-primary text-primary-foreground">
                  <Plus className="h-4 w-4 mr-2" />
                  Add Stock
                </Button>
              </div>

              {/* Stock Cards Grid */}
              {portfolio.length === 0 ? (
                <div className="text-center py-12 border border-dashed border-border rounded">
                  <Activity className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <h3 className="text-lg font-medium mb-2">Add your first stock</h3>
                  <p className="text-sm text-muted-foreground mb-4">
                    Enter a stock symbol above to start building your portfolio
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {portfolio.map((stock) => (
                    <Card key={stock.symbol} className="bg-secondary border-border">
                      <CardContent className="p-4 relative">
                        <Button
                          onClick={() => handleRemoveStock(stock.symbol)}
                          variant="ghost"
                          size="icon"
                          className="absolute top-2 right-2 h-6 w-6"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span className="sr-only">Remove {stock.symbol}</span>
                        </Button>
                        <div className="text-2xl font-semibold">{stock.symbol}</div>
                        <div className="text-sm text-muted-foreground mt-1">{stock.companyName}</div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}

              {portfolio.length > 0 && !analysisResult && (
                <div className="pt-4">
                  <Button
                    onClick={handleRunAnalysis}
                    disabled={loading}
                    className="w-full bg-primary text-primary-foreground"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Analyzing...
                      </>
                    ) : (
                      <>
                        <Activity className="h-4 w-4 mr-2" />
                        Run Analysis
                      </>
                    )}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Analysis Results */}
          {analysisResult?.result && (
            <div className="space-y-6">
              {/* Portfolio Summary */}
              <Card className="bg-card border-border">
                <CardHeader>
                  <CardTitle className="text-lg">Portfolio Summary</CardTitle>
                  <CardDescription className="text-muted-foreground">
                    {analysisResult.analysis_date}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-1">
                      <div className="text-sm text-muted-foreground">Stocks Analyzed</div>
                      <div className="text-2xl font-semibold">{analysisResult.result.portfolio_summary?.total_stocks_analyzed ?? 0}</div>
                    </div>
                    <div className="space-y-1 md:col-span-2">
                      <div className="text-sm text-muted-foreground">Market Sentiment</div>
                      <div className="text-lg font-medium">{analysisResult.result.portfolio_summary?.overall_market_sentiment ?? 'N/A'}</div>
                    </div>
                  </div>

                  {Array.isArray(analysisResult.result.portfolio_summary?.key_highlights) && analysisResult.result.portfolio_summary.key_highlights.length > 0 && (
                    <div className="space-y-2 pt-2">
                      <div className="text-sm font-medium">Key Highlights</div>
                      <ul className="space-y-2">
                        {analysisResult.result.portfolio_summary.key_highlights.map((highlight, i) => (
                          <li key={i} className="flex items-start gap-2 text-sm">
                            <CheckCircle className="h-4 w-4 text-accent mt-0.5 flex-shrink-0" />
                            <span>{highlight}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Stock Analyses */}
              {Array.isArray(analysisResult.result.stock_analyses) && analysisResult.result.stock_analyses.length > 0 && (
                <Card className="bg-card border-border">
                  <CardHeader>
                    <CardTitle className="text-lg">Stock Analysis</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ScrollArea className="h-[600px] pr-4">
                      <div className="space-y-4">
                        {analysisResult.result.stock_analyses.map((stock, i) => (
                          <Card key={i} className="bg-secondary border-border">
                            <CardHeader className="pb-3">
                              <div className="flex items-start justify-between">
                                <div>
                                  <CardTitle className="text-base">{stock.symbol ?? 'N/A'}</CardTitle>
                                  <CardDescription className="text-muted-foreground text-sm">
                                    {stock.company_name ?? 'N/A'}
                                  </CardDescription>
                                </div>
                                <div className="text-right">
                                  <div className="text-lg font-semibold">{stock.current_price ?? 'N/A'}</div>
                                  <div className={`text-sm ${(stock.day_performance ?? '').startsWith('+') ? 'text-accent' : (stock.day_performance ?? '').startsWith('-') ? 'text-destructive' : 'text-muted-foreground'}`}>
                                    {stock.day_performance ?? 'N/A'}
                                  </div>
                                </div>
                              </div>
                            </CardHeader>
                            <CardContent className="space-y-3 text-sm">
                              <div>
                                <div className="font-medium mb-1">Recent News</div>
                                <div className="text-muted-foreground">{renderMarkdown(stock.recent_news ?? '')}</div>
                              </div>
                              <div className="grid grid-cols-2 gap-4">
                                <div>
                                  <div className="font-medium mb-1">Analyst Rating</div>
                                  <Badge variant="outline" className="border-border">
                                    {stock.analyst_rating ?? 'N/A'}
                                  </Badge>
                                </div>
                                <div>
                                  <div className="font-medium mb-1">Price Target</div>
                                  <div className="text-muted-foreground">{stock.price_target ?? 'N/A'}</div>
                                </div>
                              </div>
                              <div>
                                <div className="font-medium mb-1">Recommendation</div>
                                <div className="text-muted-foreground">{renderMarkdown(stock.recommendation ?? '')}</div>
                              </div>
                            </CardContent>
                          </Card>
                        ))}
                      </div>
                    </ScrollArea>
                  </CardContent>
                </Card>
              )}

              {/* Market Trends & Recommendations */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Market Trends */}
                <Card className="bg-card border-border">
                  <CardHeader>
                    <CardTitle className="text-lg">Market Trends</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ScrollArea className="h-[400px]">
                      {renderMarkdown(analysisResult.result.market_trends ?? '')}
                    </ScrollArea>
                  </CardContent>
                </Card>

                {/* Actionable Recommendations */}
                <Card className="bg-card border-border">
                  <CardHeader>
                    <CardTitle className="text-lg">Actionable Recommendations</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <ScrollArea className="h-[400px]">
                      <ul className="space-y-3">
                        {Array.isArray(analysisResult.result.actionable_recommendations) && analysisResult.result.actionable_recommendations.length > 0 ? (
                          analysisResult.result.actionable_recommendations.map((rec, i) => (
                            <li key={i} className="flex items-start gap-2 text-sm border-l-2 border-primary pl-3 py-1">
                              <span>{rec}</span>
                            </li>
                          ))
                        ) : (
                          <div className="text-sm text-muted-foreground">No recommendations available</div>
                        )}
                      </ul>
                    </ScrollArea>
                  </CardContent>
                </Card>
              </div>

              {/* Email Preview */}
              <Card className="bg-card border-border">
                <CardHeader>
                  <CardTitle className="text-lg">Email Report Preview</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div>
                    <div className="text-sm font-medium mb-1">Subject</div>
                    <div className="text-sm text-muted-foreground">{analysisResult.result.email_subject ?? 'N/A'}</div>
                  </div>
                  <div>
                    <div className="text-sm font-medium mb-1">Body</div>
                    <div className="text-sm text-muted-foreground">{analysisResult.result.email_body ?? 'N/A'}</div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Schedule Management Section */}
          <Card className="bg-card border-border">
            <CardHeader
              className="cursor-pointer select-none hover:bg-muted/5 transition-colors"
              onClick={() => setScheduleExpanded(!scheduleExpanded)}
            >
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-lg">Schedule Management</CardTitle>
                  <CardDescription className="text-muted-foreground">
                    Manage automated analysis schedule
                  </CardDescription>
                </div>
                {scheduleExpanded ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
              </div>
            </CardHeader>
            {scheduleExpanded && (
              <CardContent className="space-y-6">
                {/* Schedule Details */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <div className="text-sm text-muted-foreground">Schedule ID</div>
                    <div className="text-sm font-mono bg-muted/30 p-2 rounded">{SCHEDULE_ID}</div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-sm text-muted-foreground">Agent ID</div>
                    <div className="text-sm font-mono bg-muted/30 p-2 rounded">{AGENT_ID}</div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-sm text-muted-foreground">Cron Expression</div>
                    <div className="text-sm font-mono bg-muted/30 p-2 rounded">{cronExpression}</div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-sm text-muted-foreground">Human Readable</div>
                    <div className="text-sm bg-muted/30 p-2 rounded">
                      {scheduleData?.cron_expression ? cronToHuman(scheduleData.cron_expression) : 'Daily at 7:00 AM'}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-sm text-muted-foreground">Timezone</div>
                    <div className="text-sm bg-muted/30 p-2 rounded">{timezone}</div>
                  </div>
                  <div className="space-y-1">
                    <div className="text-sm text-muted-foreground">Status</div>
                    <div>
                      {isScheduleActive ? (
                        <Badge className="bg-accent text-accent-foreground">Active</Badge>
                      ) : (
                        <Badge className="bg-chart-4 text-background">Paused</Badge>
                      )}
                    </div>
                  </div>
                </div>

                {/* Schedule Actions */}
                <div className="flex gap-2 pt-2">
                  {isScheduleActive ? (
                    <Button onClick={handlePauseSchedule} variant="outline" className="border-border">
                      <Pause className="h-4 w-4 mr-2" />
                      Pause Schedule
                    </Button>
                  ) : (
                    <Button onClick={handleResumeSchedule} className="bg-accent text-accent-foreground">
                      <Play className="h-4 w-4 mr-2" />
                      Resume Schedule
                    </Button>
                  )}
                  <Button
                    onClick={handleManualTrigger}
                    disabled={loading || portfolio.length === 0}
                    variant="outline"
                    className="border-border"
                  >
                    {loading ? (
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    ) : (
                      <Activity className="h-4 w-4 mr-2" />
                    )}
                    Trigger Now
                  </Button>
                </div>

                {/* Run History */}
                <div className="space-y-3 pt-4 border-t border-border">
                  <div className="text-sm font-medium">Recent Executions</div>
                  {scheduleHistory.length === 0 ? (
                    <div className="text-sm text-muted-foreground py-4 text-center">No execution history available</div>
                  ) : (
                    <div className="space-y-2">
                      {scheduleHistory.map((item, i) => (
                        <div key={i} className="flex items-center justify-between p-3 bg-muted/30 rounded text-sm">
                          <div className="flex items-center gap-3">
                            {item.status === 'success' ? (
                              <CheckCircle className="h-4 w-4 text-accent" />
                            ) : (
                              <AlertCircle className="h-4 w-4 text-destructive" />
                            )}
                            <div>
                              <div className="font-medium">{item.status === 'success' ? 'Success' : 'Failed'}</div>
                              {item.error_message && (
                                <div className="text-xs text-destructive">{item.error_message}</div>
                              )}
                            </div>
                          </div>
                          <div className="text-muted-foreground text-xs">
                            {new Date(item.executed_at ?? '').toLocaleString()}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </CardContent>
            )}
          </Card>

          {/* Agent Status */}
          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="text-sm">Agent Status</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-2 text-sm">
                  <div className={`h-2 w-2 rounded-full ${activeAgentId === AGENT_ID ? 'bg-accent animate-pulse' : 'bg-muted'}`} />
                  <span className="text-muted-foreground">Stock Analysis Agent</span>
                  {activeAgentId === AGENT_ID && (
                    <Badge variant="outline" className="border-accent text-accent text-xs">Active</Badge>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>
        </main>
      </div>
    </div>
  )
}
