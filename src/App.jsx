import { useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import './App.css'

const api = '/api/v1'

// Fixed categorical order (validated for color-blind separation). Colors follow the
// category name, never its rank, so a category keeps its color in every chart.
const palette = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4']
const remainderColor = '#c3c2b7'

function errorMessage(error, fallback) {
  if (axios.isAxiosError(error)) {
    const apiMessage = error.response?.data?.message
    if (typeof apiMessage === 'string' && apiMessage) return apiMessage
    if (!error.response) return 'Could not reach the API. Start Laravel with "php artisan serve --port=8001" in the backend folder.'
  }
  return fallback
}

const num = (value) => Number(value) || 0
const money = (value) => num(value).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const count = (value) => num(value).toLocaleString()
const fixed2 = (value) => num(value).toFixed(2)

// Group prices into equal-width bins (e.g. 0–50, 50–100, ...).
function histogram(prices, width = 50) {
  if (prices.length === 0) return []
  const top = Math.ceil(Math.max(...prices) / width) * width
  const bins = Array.from({ length: top / width }, (_, i) => ({
    label: `${i * width}–${(i + 1) * width}`,
    value: 0,
  }))
  prices.forEach((price) => {
    bins[Math.min(Math.floor(price / width), bins.length - 1)].value += 1
  })
  return bins
}

function App() {
  const [data, setData] = useState(null)
  const [categories, setCategories] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([
      axios.get(`${api}/products/queries`, { signal: controller.signal }),
      axios.get(`${api}/categories`, { signal: controller.signal }),
    ])
      .then(([queryResponse, categoryResponse]) => {
        setData(queryResponse.data.data)
        setCategories(categoryResponse.data.data)
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(errorMessage(err, 'The dashboard could not be loaded.'))
      })
    return () => controller.abort()
  }, [])

  const charts = useMemo(() => {
    if (!data) return null

    const categoryNames = [...new Set(data.totalPricePerCategory.map((row) => row.name))].sort()
    const colorOf = Object.fromEntries(categoryNames.map((name, i) => [name, palette[i % palette.length]]))

    const countByCategory = {}
    data.productsWithCategory.forEach((product) => {
      const name = product.category?.name ?? 'Uncategorized'
      countByCategory[name] = (countByCategory[name] ?? 0) + 1
    })

    const totalProducts = data.nameAndPrice.length
    const toBar = (product) => ({ label: product.name, value: num(product.price) })
    const perCategory = (rows, key) => rows.map((row) => ({ label: row.name, value: num(row[key]) }))
    const byName = (rows) => [...rows].sort((a, b) => a.label.localeCompare(b.label))

    const ordered = data.productsOrderedByPrice
    const mostProducts = Object.entries(countByCategory).sort((a, b) => b[1] - a[1])[0]
    const sortedAverages = data.averagePriceSorted

    return {
      colorOf,
      summary: {
        cheapest: ordered[0],
        priciest: ordered[ordered.length - 1],
        mostProducts: mostProducts ? { name: mostProducts[0], count: mostProducts[1] } : null,
        lowestAverage: sortedAverages[0],
        highestAverage: sortedAverages[sortedAverages.length - 1],
      },
      priceScale: Math.ceil(num(data.highestPrice) / 100) * 100 || 100,
      nameAndPrice: histogram(data.nameAndPrice.map((product) => num(product.price))),
      productsWithCategory: categoryNames.map((name) => ({ label: name, value: countByCategory[name] ?? 0 })),
      productsOrderedByPrice: data.productsOrderedByPrice.map(toBar),
      firstFiveProducts: data.firstFiveProducts.map(toBar),
      priceGreaterThanOrEqual: [
        { label: 'Price ≥ 3', value: data.priceGreaterThanOrEqual.length, color: palette[0] },
        { label: 'Price < 3', value: totalProducts - data.priceGreaterThanOrEqual.length, color: remainderColor },
      ],
      electronics: histogram(data.electronics.map((product) => num(product.price))),
      totalPrice: byName(perCategory(data.totalPricePerCategory, 'total_price'))
        .map((row) => ({ ...row, color: colorOf[row.label] })),
      totalPricePerCategory: byName(perCategory(data.totalPricePerCategory, 'total_price')),
      averagePricePerCategory: byName(perCategory(data.averagePricePerCategory, 'avg_price')),
      lowestPricePerCategory: byName(perCategory(data.lowestPricePerCategory, 'min_price')),
      // Keep the query's own ORDER BY avg_price ASC order here.
      averagePriceSorted: perCategory(data.averagePriceSorted, 'avg_price'),
      electronicsAndBooks: perCategory(data.electronicsAndBooks, 'avg_price'),
    }
  }, [data])

  return (
    <div className="container">
      <h1>Product Management Dashboard</h1>
      <p className="subtitle">Manage products, categories, and inventory information.</p>

      <nav className="tabs">
        <button className="active">Overview</button>
      </nav>

      <h2 className="page-title">Overview</h2>

      {error && <div className="error" role="alert">{error}</div>}

      <section className="stats" aria-label="Overall summary">
        <Stat label="Total Products" value={data ? data.nameAndPrice.length : '—'} />
        <Stat label="Categories" value={charts ? charts.productsWithCategory.length : '—'} />
        <Stat label="Total Value" value={data ? fixed2(data.totalPrice) : '—'} />
        <Stat label="Average Price" value={data ? fixed2(data.averagePrice) : '—'} />
      </section>

      {!data && !error && <p className="loading">Loading dashboard...</p>}

      {charts && categories.length > 0 && (
        <>
          <h2>Product Categories</h2>
          <div className="category-grid">
            {categories.map((category) => {
              const productCount = num(category.products_count)
              const value = num(category.products_sum_price)
              const share = data.nameAndPrice.length ? (productCount / data.nameAndPrice.length) * 100 : 0
              return (
                <article key={category.id} className="category-card" style={{ borderTopColor: charts.colorOf[category.name] ?? palette[0] }}>
                  <h3>{category.name}</h3>
                  <p className="category-description">{category.description}</p>
                  <dl>
                    <div><dt>Products</dt><dd>{count(productCount)}</dd></div>
                    <div><dt>Total Value</dt><dd>{money(value)}</dd></div>
                    <div><dt>Avg Price</dt><dd>{money(productCount ? value / productCount : 0)}</dd></div>
                  </dl>
                  <div className="share" aria-label={`${share.toFixed(1)}% of all products`}>
                    <span className="share-fill" style={{ width: `${share}%` }} />
                  </div>
                  <div className="share-label">{share.toFixed(1)}% of all products</div>
                </article>
              )
            })}
          </div>
        </>
      )}

      {charts && (
        <>
          <h2>A. Retrieving Data</h2>
          <div className="grid">
            <Card name="nameAndPrice" title="Product price distribution (all products)" wide>
              <Columns bins={charts.nameAndPrice} axisLabel="Price range" />
            </Card>
            <Card name="productsWithCategory" title="Number of products per category">
              <BarList rows={charts.productsWithCategory} format={count} />
            </Card>
            <Card name="firstFiveProducts" title="Price of the first 5 products">
              <BarList rows={charts.firstFiveProducts} format={money} />
            </Card>
            <Card name="productsOrderedByPrice" title="All products ordered by price (ascending)" wide>
              <LineChart points={charts.productsOrderedByPrice} max={charts.priceScale} format={money} axisLabel="Products, cheapest → most expensive" />
            </Card>
          </div>

          <h2>B. Filtering Data</h2>
          <div className="grid">
            <Card name="priceGreaterThanOrEqual" title="Products with price ≥ 3">
              <Doughnut slices={charts.priceGreaterThanOrEqual} format={count} unit="products" />
            </Card>
            <Card name="electronics" title="Electronics price distribution">
              <Columns bins={charts.electronics} axisLabel="Price range" />
            </Card>
          </div>

          <h2>C. Aggregating Data</h2>
          <div className="grid">
            <Card name="totalPrice" title="Total price of all products">
              <Doughnut slices={charts.totalPrice} format={money} unit="total price" centerValue={money(data.totalPrice)} />
            </Card>
            <Card name="averagePrice" title="Average price per product">
              <Meter value={num(data.averagePrice)} max={charts.priceScale} format={money} />
            </Card>
            <Card name="highestPrice" title="Highest product price">
              <Meter value={num(data.highestPrice)} max={charts.priceScale} format={money} />
            </Card>
            <Card name="lowestPrice" title="Lowest product price">
              <Meter value={num(data.lowestPrice)} max={charts.priceScale} format={money} />
            </Card>
          </div>

          <h2>D. Grouping, Filtering, and Sorting</h2>
          <div className="grid">
            <Card name="totalPricePerCategory" title="Total price per category">
              <BarList rows={charts.totalPricePerCategory} format={money} />
            </Card>
            <Card name="averagePricePerCategory" title="Average price per category">
              <BarList rows={charts.averagePricePerCategory} format={money} />
            </Card>
            <Card name="lowestPricePerCategory" title="Lowest price per category">
              <BarList rows={charts.lowestPricePerCategory} format={money} />
            </Card>
            <Card name="averagePriceSorted" title="Average price per category, sorted ascending">
              <BarList rows={charts.averagePriceSorted} format={money} />
            </Card>
            <Card name="electronicsAndBooks" title="Average price: Electronics and Books">
              <BarList rows={charts.electronicsAndBooks} format={money} />
            </Card>
          </div>

          <h2>Product Summary</h2>
          <section className="summary-grid" aria-label="Product summary">
            <SummaryItem label="Total Products" value={count(data.nameAndPrice.length)} />
            <SummaryItem label="Total Value" value={money(data.totalPrice)} />
            <SummaryItem label="Average Price" value={money(data.averagePrice)} />
            <SummaryItem label="Electronics Products" value={count(data.electronics.length)} />
            <SummaryItem label="Highest Price" value={money(data.highestPrice)} note={charts.summary.priciest?.name} />
            <SummaryItem label="Lowest Price" value={money(data.lowestPrice)} note={charts.summary.cheapest?.name} />
            <SummaryItem
              label="Most Products"
              value={charts.summary.mostProducts?.name ?? '—'}
              note={charts.summary.mostProducts && `${count(charts.summary.mostProducts.count)} products`}
            />
            <SummaryItem
              label="Highest Avg Price Category"
              value={charts.summary.highestAverage?.name ?? '—'}
              note={charts.summary.highestAverage && `avg ${money(charts.summary.highestAverage.avg_price)}`}
            />
          </section>
        </>
      )}
    </div>
  )
}

function Stat({ label, value }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
    </div>
  )
}

function SummaryItem({ label, value, note }) {
  return (
    <div className="summary-item">
      <div className="stat-label">{label}</div>
      <div className="summary-value">{value}</div>
      {note && <div className="summary-note" title={note}>{note}</div>}
    </div>
  )
}

// One card per key of $queryResults.
function Card({ name, title, wide = false, children }) {
  return (
    <figure className={wide ? 'card wide' : 'card'}>
      <figcaption>
        <code className="key">{name}</code>
        <span className="card-title">{title}</span>
      </figcaption>
      {children}
    </figure>
  )
}

// A single value shown against the full price scale (0 → max).
function Meter({ value, max, format }) {
  const ticks = Array.from({ length: 6 }, (_, i) => (max / 5) * i)
  return (
    <div className="meter" role="img" aria-label={`${format(value)} out of a 0 to ${format(max)} price scale`}>
      <div className="meter-value">{format(value)}</div>
      <div className="meter-track">
        <span className="meter-fill" style={{ width: `${Math.min(value / max, 1) * 100}%` }} />
      </div>
      <div className="meter-ticks">
        {ticks.map((tick) => <span key={tick} style={{ left: `${(tick / max) * 100}%` }}>{tick.toLocaleString()}</span>)}
      </div>
    </div>
  )
}

// Line through every product in query order, with a crosshair + tooltip on hover.
function LineChart({ points, max, format, axisLabel }) {
  const [hovered, setHovered] = useState(null)
  if (points.length === 0) return <p className="empty">No data.</p>

  const last = Math.max(points.length - 1, 1)
  const ticks = Array.from({ length: 6 }, (_, i) => (max / 5) * i)
  const path = points.map((point, i) => `${i},${max - point.value}`).join(' ')

  function track(event) {
    const box = event.currentTarget.getBoundingClientRect()
    const ratio = Math.min(Math.max((event.clientX - box.left) / box.width, 0), 1)
    setHovered(Math.round(ratio * last))
  }

  const point = hovered === null ? null : points[hovered]
  const x = hovered === null ? 0 : (hovered / last) * 100
  const y = point ? (1 - point.value / max) * 100 : 0

  return (
    <div className="line-chart">
      <div className="line-plot">
        {ticks.map((tick) => (
          <div key={tick} className="gridline" style={{ bottom: `${(tick / max) * 100}%` }}>
            <span>{tick.toLocaleString()}</span>
          </div>
        ))}
        <div className="line-area" onMouseMove={track} onMouseLeave={() => setHovered(null)}>
          <svg viewBox={`0 0 ${last} ${max}`} preserveAspectRatio="none" aria-hidden="true">
            <polyline points={path} fill="none" stroke="#2a78d6" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </svg>
          {point && (
            <>
              <span className="crosshair" style={{ left: `${x}%` }} />
              <span className="line-dot" style={{ left: `${x}%`, top: `${y}%` }} />
              <span className={x > 70 ? 'tooltip line-tooltip flip' : 'tooltip line-tooltip'} style={{ left: `${x}%`, top: `${y}%` }}>
                <strong>{point.label}</strong>
                <span>#{(hovered + 1).toLocaleString()} of {points.length.toLocaleString()} · {format(point.value)}</span>
              </span>
            </>
          )}
        </div>
      </div>
      <div className="axis-label">{axisLabel}</div>
    </div>
  )
}

// Horizontal bars, one series. Value printed at each bar's tip.
function BarList({ rows, format }) {
  const [hovered, setHovered] = useState(null)
  const max = Math.max(...rows.map((row) => row.value), 1)
  const total = rows.reduce((sum, row) => sum + row.value, 0)

  if (rows.length === 0) return <p className="empty">No data.</p>

  return (
    <div className="bars">
      {rows.map((row, i) => {
        const share = total ? ((row.value / total) * 100).toFixed(1) : '0.0'
        return (
          <div
            key={`${row.label}-${i}`}
            className="bar-row"
            tabIndex={0}
            onMouseEnter={() => setHovered(i)}
            onMouseLeave={() => setHovered(null)}
            onFocus={() => setHovered(i)}
            onBlur={() => setHovered(null)}
            aria-label={`${row.label}: ${format(row.value)}`}
          >
            <span className="bar-label" title={row.label}>{row.label}</span>
            <span className="bar-track">
              <span className="bar" style={{ width: `calc((100% - 84px) * ${row.value / max})` }} />
              <span className="bar-value">{format(row.value)}</span>
            </span>
            {hovered === i && (
              <span className="tooltip" role="tooltip">
                <strong>{row.label}</strong>
                <span>{format(row.value)} · {share}% of shown total</span>
              </span>
            )}
          </div>
        )
      })}
    </div>
  )
}

// Vertical columns for a histogram: adjacent bins, count on each cap.
function Columns({ bins, axisLabel }) {
  const [hovered, setHovered] = useState(null)
  const max = Math.max(...bins.map((bin) => bin.value), 1)

  if (bins.length === 0) return <p className="empty">No data.</p>

  return (
    <div className="columns-wrap">
      <div className="columns">
        {bins.map((bin, i) => (
          <div
            key={bin.label}
            className="column-slot"
            tabIndex={0}
            onMouseEnter={() => setHovered(i)}
            onMouseLeave={() => setHovered(null)}
            onFocus={() => setHovered(i)}
            onBlur={() => setHovered(null)}
            aria-label={`${bin.label}: ${bin.value} products`}
          >
            <span className="column-value">{bin.value}</span>
            <span className="column" style={{ height: `${(bin.value / max) * 100}%` }} />
            {hovered === i && (
              <span className="tooltip column-tooltip" role="tooltip">
                <strong>{bin.label}</strong>
                <span>{bin.value.toLocaleString()} products</span>
              </span>
            )}
          </div>
        ))}
      </div>
      <div className="column-labels">
        {bins.map((bin) => <span key={bin.label}>{bin.label}</span>)}
      </div>
      <div className="axis-label">{axisLabel}</div>
    </div>
  )
}

// Doughnut with a direct legend (name, value, percent). Hover a slice or legend row.
function Doughnut({ slices, format, unit, centerValue }) {
  const [hovered, setHovered] = useState(null)
  const total = slices.reduce((sum, slice) => sum + slice.value, 0)
  const radius = 60
  const circumference = 2 * Math.PI * radius
  const visible = slices.filter((slice) => slice.value > 0).length
  const gap = visible > 1 ? 2 : 0

  const lengths = slices.map((slice) => (total ? (slice.value / total) * circumference : 0))
  const arcs = slices.map((slice, i) => ({
    ...slice,
    i,
    length: Math.max(lengths[i] - gap, 0),
    offset: lengths.slice(0, i).reduce((sum, length) => sum + length, 0),
  }))

  const active = hovered === null ? null : slices[hovered]
  const pct = (value) => (total ? ((value / total) * 100).toFixed(1) : '0.0')

  return (
    <div className="doughnut">
      <svg viewBox="0 0 160 160" role="img" aria-label={slices.map((s) => `${s.label} ${pct(s.value)}%`).join(', ')}>
        <g transform="rotate(-90 80 80)">
          {arcs.map((arc) => arc.length > 0 && (
            <circle
              key={arc.label}
              cx="80"
              cy="80"
              r={radius}
              fill="none"
              stroke={arc.color}
              strokeWidth={hovered === arc.i ? 26 : 22}
              strokeDasharray={`${arc.length} ${circumference}`}
              strokeDashoffset={-arc.offset}
              onMouseEnter={() => setHovered(arc.i)}
              onMouseLeave={() => setHovered(null)}
            />
          ))}
        </g>
        <text x="80" y="76" textAnchor="middle" className={centerValue && !active ? 'doughnut-big long' : 'doughnut-big'}>
          {active ? `${pct(active.value)}%` : (centerValue ?? format(total))}
        </text>
        <text x="80" y="94" textAnchor="middle" className="doughnut-small">
          {active ? active.label : unit}
        </text>
      </svg>
      <ul className="legend">
        {slices.map((slice, i) => (
          <li
            key={slice.label}
            className={hovered === i ? 'active' : ''}
            onMouseEnter={() => setHovered(i)}
            onMouseLeave={() => setHovered(null)}
          >
            <span className="swatch" style={{ background: slice.color }} />
            <span className="legend-name">{slice.label}</span>
            <span className="legend-value">{format(slice.value)} · {pct(slice.value)}%</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default App
