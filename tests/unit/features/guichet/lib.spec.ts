import { describe, it, expect } from 'vitest'
import {
  ACTION_LABEL, DONE_LABEL, TAB_LABEL, actionForTab, actionOfRow, isAutomatic, tabOfAction,
} from '@/features/guichet/lib/actions'
import { cleanScan, scanContext } from '@/features/guichet/lib/scan'
import type { GuichetAction, GuichetTab } from '@/features/guichet/types'

describe('actionForTab', () => {
  const cases: Array<[GuichetTab, GuichetAction[], GuichetAction | null]> = [
    ['RECEPTION', ['RECEIVE'], 'RECEIVE'],
    ['RECEPTION', ['MARK_ARRIVED'], 'MARK_ARRIVED'],
    ['RECEPTION', ['HAND_OVER'], null],
    ['RECEPTION', ['DELIVER'], null],
    ['REMISE', ['HAND_OVER'], 'HAND_OVER'],
    ['REMISE', ['RECEIVE'], null],
    ['REMISE', [], null],
    ['LIVRAISON', ['DELIVER_WITH_CODE'], 'DELIVER_WITH_CODE'],
    ['LIVRAISON', ['DELIVER'], 'DELIVER'],
    ['LIVRAISON', ['MARK_ARRIVED'], null],
  ]
  it.each(cases)('onglet %s, actions %j → %s', (tab, actions, expected) => {
    expect(actionForTab({ actions }, tab)).toBe(expected)
  })
})

describe('gestes', () => {
  it('seuls recevoir, remettre et marquer arrivé partent seuls', () => {
    expect((['RECEIVE', 'HAND_OVER', 'MARK_ARRIVED'] as GuichetAction[]).every(isAutomatic)).toBe(true)
    expect(isAutomatic('DELIVER')).toBe(false)
    expect(isAutomatic('DELIVER_WITH_CODE')).toBe(false)
  })

  it('onglet de chaque geste', () => {
    expect(tabOfAction('RECEIVE')).toBe('RECEPTION')
    expect(tabOfAction('MARK_ARRIVED')).toBe('RECEPTION')
    expect(tabOfAction('HAND_OVER')).toBe('REMISE')
    expect(tabOfAction('DELIVER')).toBe('LIVRAISON')
    expect(tabOfAction('DELIVER_WITH_CODE')).toBe('LIVRAISON')
  })

  it('libellés', () => {
    expect(TAB_LABEL.REMISE).toBe('Remise')
    expect(ACTION_LABEL.DELIVER_WITH_CODE).toBe('Saisir le code')
    expect(DONE_LABEL.RECEIVE).toBe('Colis reçu')
    expect(DONE_LABEL.HAND_OVER).toBe('Remis au voyageur')
    expect(DONE_LABEL.MARK_ARRIVED).toBe('Arrivé au magasin')
  })
})

describe('actionOfRow (même table que le lookup du back)', () => {
  type Row = Parameters<typeof actionOfRow>[0]
  const cases: Array<[Row, GuichetAction | null]> = [
    [{ kind: 'APP', side: 'DEPARTURE', status: 'ACCEPTED' }, 'RECEIVE'],
    [{ kind: 'APP', side: 'DEPARTURE', status: 'HANDED_OVER' }, 'HAND_OVER'],
    [{ kind: 'APP', side: 'DEPARTURE', status: 'IN_TRANSIT' }, null],
    [{ kind: 'APP', side: 'ARRIVAL', status: 'HANDED_OVER' }, 'MARK_ARRIVED'],
    [{ kind: 'APP', side: 'ARRIVAL', status: 'IN_TRANSIT' }, 'MARK_ARRIVED'],
    [{ kind: 'APP', side: 'ARRIVAL', status: 'ARRIVED' }, 'DELIVER_WITH_CODE'],
    [{ kind: 'APP', side: 'ARRIVAL', status: 'COMPLETED' }, null],
    [{ kind: 'EXTERNAL', side: 'DEPARTURE', status: 'AT_DEPARTURE_STORE' }, 'HAND_OVER'],
    [{ kind: 'EXTERNAL', side: 'DEPARTURE', status: 'WITH_TRAVELER' }, null],
    [{ kind: 'EXTERNAL', side: 'ARRIVAL', status: 'WITH_TRAVELER' }, 'MARK_ARRIVED'],
    [{ kind: 'EXTERNAL', side: 'ARRIVAL', status: 'ARRIVED' }, 'DELIVER'],
    [{ kind: 'EXTERNAL', side: 'ARRIVAL', status: 'DELIVERED' }, null],
  ]
  it.each(cases)('%j → %s', (row, expected) => {
    expect(actionOfRow(row)).toBe(expected)
  })
})

describe('lecture d’une saisie', () => {
  it('cleanScan retire retours chariot et espaces', () => {
    expect(cleanScan('  DON-77B1MN3P\r\n')).toBe('DON-77B1MN3P')
  })

  it('un numéro tapé ou lu au lecteur est MANUAL', () => {
    expect(scanContext('DON-77B1MN3P')).toEqual({ method: 'MANUAL' })
    expect(scanContext('don 77b1mn3p')).toEqual({ method: 'MANUAL' })
  })

  it('l’URL d’un QR Yadony est QR, avec son jeton k', () => {
    const uuid = '123e4567-e89b-12d3-a456-426614174000'
    expect(scanContext(`https://yadony.com/tracking/${uuid}/scan?k=abc123`)).toEqual({ method: 'QR', qrToken: 'abc123' })
    expect(scanContext(`https://yadony.com/tracking/${uuid}/scan`)).toEqual({ method: 'QR' })
  })

  it('l’URL d’un colis hors Yadony est QR', () => {
    expect(scanContext(`https://yadony.com/c/${'a'.repeat(43)}`)).toEqual({ method: 'QR' })
  })

  it('URL illisible : QR sans jeton', () => {
    const uuid = '123e4567-e89b-12d3-a456-426614174000'
    expect(scanContext(`/tracking/${uuid}/scan?k=zz`)).toEqual({ method: 'QR' })
  })
})
