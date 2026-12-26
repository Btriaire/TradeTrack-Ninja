import { useState, useEffect, useMemo } from 'react'
import {
  collection, doc, setDoc, deleteDoc, updateDoc,
  onSnapshot, query, orderBy, writeBatch, deleteField
} from 'firebase/firestore'
import { User } from 'firebase/auth'
import { db } from '../firebase'
import type { PortfolioPosition } from '../types'

export interface Sale {
  quantity: number
  price: number
  date: string
  fxEur: number
  fees: number
}

const write = async (message: string, action: () => Promise<void>) => {
  try {
    await action()
  } catch (e) {
    console.error(e)
    window.alert(message)
  }
}

export function usePortfolio(user: User | null) {
  const [lots, setLots] = useState<PortfolioPosition[]>([])

  useEffect(() => {
    if (!user) {
      setLots([])
      return
    }

    const q = query(
      collection(db, 'users', user.uid, 'portfolio'),
      orderBy('buy_date', 'desc')
    )
    const unsub = onSnapshot(q, snap => {
      setLots(snap.docs.map(d => ({ id: d.id, ...d.data() } as PortfolioPosition)))
    })
    return unsub
  }, [user])

  const positions = useMemo(
    () => lots.filter(lot => !lot.sell_date),
    [lots]
  )

  const sales = useMemo(
    () => lots
      .filter(lot => lot.sell_date)
      .sort((a, b) => (b.sell_date ?? '').localeCompare(a.sell_date ?? '')),
    [lots]
  )

  const addPosition = async (pos: Omit<PortfolioPosition, 'id'>) => {
    if (!user) return
    const uid = user.uid
    const id = `${pos.symbol}_${Date.now()}`
    await write(`${pos.symbol} n'a pas pu être enregistré dans le portfolio.`, async () => {
      await setDoc(doc(db, 'users', uid, 'portfolio', id), {
        ...pos,
        createdAt: Date.now(),
      })
    })
  }

  const removePosition = async (id: string) => {
    if (!user) return
    const uid = user.uid
    await write("La position n'a pas pu être supprimée.", async () => {
      await deleteDoc(doc(db, 'users', uid, 'portfolio', id))
    })
  }

  const updatePosition = async (id: string, patch: Partial<PortfolioPosition>) => {
    if (!user) return
    const uid = user.uid
    await write("La position n'a pas pu être mise à jour.", async () => {
      await updateDoc(doc(db, 'users', uid, 'portfolio', id), patch)
    })
  }

  const sellPosition = async (id: string, sale: Sale) => {
    if (!user) return
    const uid = user.uid
    const lot = positions.find(p => p.id === id)
    if (!lot || lot.sell_date) return

    const soldFields = {
      sell_price: sale.price,
      sell_date: sale.date,
      sell_fx_eur: sale.fxEur,
      sell_fees: sale.fees,
    }

    if (lot.quantity - sale.quantity <= 0.0001) {
      await write("La vente n'a pas pu être enregistrée.", async () => {
        await updateDoc(doc(db, 'users', uid, 'portfolio', id), soldFields)
      })
      return
    }

    await write("La vente n'a pas pu être enregistrée.", async () => {
      const batch = writeBatch(db)
      const proportionalFees = (lot.fees ?? 0) * sale.quantity / lot.quantity
      const remainingFees = (lot.fees ?? 0) - proportionalFees
      const lotData = { ...lot }
      delete (lotData as Partial<PortfolioPosition>).id
      const soldId = `${lot.symbol}_${Date.now()}_sold`

      batch.update(doc(db, 'users', uid, 'portfolio', id), {
        quantity: lot.quantity - sale.quantity,
        fees: remainingFees,
      })

      batch.set(doc(db, 'users', uid, 'portfolio', soldId), {
        ...lotData,
        quantity: sale.quantity,
        fees: proportionalFees,
        ...soldFields,
        createdAt: Date.now(),
      })

      await batch.commit()
    })
  }

  const cancelSale = async (id: string) => {
    if (!user) return
    const uid = user.uid
    await write("L'annulation de la vente n'a pas pu être enregistrée.", async () => {
      await updateDoc(doc(db, 'users', uid, 'portfolio', id), {
        sell_price: deleteField(),
        sell_date: deleteField(),
        sell_fx_eur: deleteField(),
        sell_fees: deleteField(),
      })
    })
  }

  return { positions, sales, addPosition, removePosition, updatePosition, sellPosition, cancelSale }
}
