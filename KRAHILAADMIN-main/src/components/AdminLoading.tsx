import styles from './AdminLoading.module.css'

export function AdminLoading({ dashboard = false }: { dashboard?: boolean }) {
  return (
    <div className={dashboard ? styles.dashboard : styles.login} role="status" aria-live="polite" aria-busy="true">
      <span className={styles.srOnly}>Loading admin {dashboard ? 'dashboard' : 'session'}…</span>
      <div className={styles.surface} aria-hidden="true">
        <div className={styles.brand}>K</div>
        <div className={`${styles.bone} ${styles.heading}`} />
        <div className={`${styles.bone} ${styles.subtitle}`} />
        {dashboard ? (
          <>
            <div className={styles.metrics}>{[0, 1, 2, 3].map(item => <div className={styles.bone} key={item} />)}</div>
            <div className={`${styles.bone} ${styles.chart}`} />
            <div className={styles.rows}>{[0, 1, 2].map(item => <div className={styles.bone} key={item} />)}</div>
          </>
        ) : (
          <div className={styles.fields}>{[0, 1, 2, 3].map(item => <div className={styles.bone} key={item} />)}</div>
        )}
      </div>
    </div>
  )
}
