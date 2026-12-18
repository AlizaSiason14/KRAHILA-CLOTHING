import styles from './CatalogLoading.module.css'

export function CatalogLoading() {
  return (
    <div className={styles.screen} role="status" aria-live="polite" aria-busy="true">
      <span className={styles.srOnly}>Loading products…</span>
      <div aria-hidden="true">
        <div className={styles.header}><span>KRAHILA / CLOTHING LINE</span><div className={styles.bone} /></div>
        <div className={styles.content}>
          <div className={`${styles.bone} ${styles.eyebrow}`} />
          <div className={`${styles.bone} ${styles.heading}`} />
          <div className={`${styles.bone} ${styles.copy}`} />
          <div className={styles.grid}>{[0, 1, 2, 3].map(item => (
            <div key={item}><div className={`${styles.bone} ${styles.picture}`} /><div className={`${styles.bone} ${styles.name}`} /><div className={`${styles.bone} ${styles.price}`} /></div>
          ))}</div>
        </div>
      </div>
    </div>
  )
}
